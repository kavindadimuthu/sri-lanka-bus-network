#!/usr/bin/env node
// Pathfinder LK admin tool: create and recover admin accounts directly in the database.
// Only someone who has the database address (DATABASE_URL) can run it, which is what makes it safe.
//
//   npm run admin -- list
//   npm run admin -- create --email you@example.com --name "Your Name"
//   npm run admin -- promote --email someone@example.com
//   npm run admin -- demote --email someone@example.com
//   npm run admin -- reset-password --email you@example.com
//
// The database: DATABASE_URL from the environment, otherwise from web/.env.local.
// To work on the live site, pass the production address for one command, e.g.
//   DATABASE_URL="postgres://…neon.tech/…" npm run admin -- list
// Passwords are typed privately (not shown, not saved in shell history), or taken from ADMIN_PASSWORD if set.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import postgres from "postgres";
import bcrypt from "bcryptjs";

const here = dirname(fileURLToPath(import.meta.url));
const [cmd, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i++) if (rest[i].startsWith("--")) opt[rest[i].slice(2)] = rest[i + 1]?.startsWith("--") ? true : rest[++i];

function fail(msg) { console.error(`\n✗ ${msg}\n`); process.exit(1); }
function help() {
  console.log(`Pathfinder LK admin tool

  list                                   show all admins
  create --email E --name N              create a new admin account (asks for a password)
  promote --email E                      make an existing account admin (also lifts a suspension)
  demote --email E                       make an admin a normal contributor (the last admin can't be demoted)
  reset-password --email E               set a new password for any account

Database: DATABASE_URL, or web/.env.local. Password: typed privately, or ADMIN_PASSWORD.`);
}

function databaseUrl() {
  if (process.env.DATABASE_URL || process.env.POSTGRES_URL) return process.env.DATABASE_URL || process.env.POSTGRES_URL;
  const f = join(here, "..", ".env.local");
  if (existsSync(f)) {
    const m = readFileSync(f, "utf8").match(/^\s*(?:DATABASE_URL|POSTGRES_URL)\s*=\s*"?([^"\n]+)"?/m);
    if (m) return m[1].trim();
  }
  fail("No database address. Set DATABASE_URL or add it to web/.env.local.");
}

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (a) => { rl.close(); if (hidden) process.stdout.write("\n"); resolve(a); });
  });
}

async function password() {
  if (process.env.ADMIN_PASSWORD) {
    if (process.env.ADMIN_PASSWORD.length < 8) fail("ADMIN_PASSWORD must be at least 8 characters.");
    return process.env.ADMIN_PASSWORD;
  }
  if (!process.stdin.isTTY) fail("Run this in a terminal to type the password, or set ADMIN_PASSWORD.");
  const a = await ask("Password (8+ characters, hidden): ", true);
  if (a.length < 8) fail("Password must be at least 8 characters.");
  const b = await ask("Type it again: ", true);
  if (a !== b) fail("The passwords don't match.");
  return a;
}

const email = () => {
  const e = String(opt.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) fail("Give an email with --email you@example.com");
  return e;
};

if (!cmd || cmd === "help" || opt.help) { help(); process.exit(0); }
if (!["list", "create", "promote", "demote", "reset-password"].includes(cmd)) { help(); fail(`Unknown command "${cmd}".`); }

const url = databaseUrl();
const local = /localhost|127\.0\.0\.1/.test(url);
const db = postgres(url, { max: 1, ssl: local ? false : "require", prepare: false, onnotice: () => {} });
const where = url.replace(/\/\/[^@]*@/, "//***@").replace(/\?.*$/, "");
console.log(`Database: ${where}`);

try {
  const [t] = await db`select to_regclass('public.users') as t`;
  if (!t.t) fail("This database has no tables yet. Open the website once (it creates them), then run this again.");
  // admin roles live in users.role; make sure the old ADMIN_EMAILS setting can't be picked up later
  await db`create table if not exists app_meta (key text primary key, value text, updated_at timestamptz not null default now())`;

  if (cmd === "list") {
    const rows = await db`select id, email, name, created_at, last_seen from users where role = 'admin' order by id`;
    if (!rows.length) console.log("No admins yet. Create one with: npm run admin -- create --email you@example.com --name \"Your Name\"");
    for (const r of rows) console.log(`  #${r.id}  ${r.email}  (${r.name})  joined ${r.created_at.toISOString().slice(0, 10)}${r.last_seen ? `, last active ${r.last_seen.toISOString().slice(0, 10)}` : ""}`);
  }

  if (cmd === "create") {
    const e = email();
    const name = String(opt.name || "").trim();
    if (name.length < 2) fail('Give a display name with --name "Your Name"');
    const [exists] = await db`select id, role from users where email = ${e}`;
    if (exists) fail(`${e} already has an account (#${exists.id}, ${exists.role}). Use "promote" or "reset-password" instead.`);
    const hash = await bcrypt.hash(await password(), 10);
    const [u] = await db`insert into users (email, name, password_hash, role) values (${e}, ${name.slice(0, 60)}, ${hash}, 'admin') returning id`;
    await db`insert into app_meta (key, value) values ('admin_emails_migrated', 'via admin tool') on conflict (key) do nothing`;
    console.log(`✓ Created admin #${u.id} ${e}. Log in on the website with this email and password.`);
  }

  if (cmd === "promote") {
    const e = email();
    const [u] = await db`update users set role = 'admin', suspended_at = null, suspend_reason = null, muted = false where email = ${e} returning id`;
    if (!u) fail(`No account with ${e}. Use "create" instead.`);
    await db`insert into app_meta (key, value) values ('admin_emails_migrated', 'via admin tool') on conflict (key) do nothing`;
    console.log(`✓ ${e} (#${u.id}) is now an admin.`);
  }

  if (cmd === "demote") {
    const e = email();
    const [u] = await db`select id, role from users where email = ${e}`;
    if (!u) fail(`No account with ${e}.`);
    if (u.role !== "admin") fail(`${e} is not an admin.`);
    const [{ n }] = await db`select count(*)::int as n from users where role = 'admin'`;
    if (n <= 1) fail("That is the last admin. Promote or create another admin first.");
    await db`update users set role = 'contributor' where id = ${u.id}`;
    console.log(`✓ ${e} (#${u.id}) is now a contributor.`);
  }

  if (cmd === "reset-password") {
    const e = email();
    const [u] = await db`select id from users where email = ${e}`;
    if (!u) fail(`No account with ${e}.`);
    const hash = await bcrypt.hash(await password(), 10);
    await db`update users set password_hash = ${hash} where id = ${u.id}`;
    console.log(`✓ New password set for ${e} (#${u.id}).`);
  }
} finally {
  await db.end({ timeout: 2 });
}
