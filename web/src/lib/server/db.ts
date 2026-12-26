import "server-only";
import postgres from "postgres";

// One connection pool per server instance. DATABASE_URL comes from the Neon integration on Vercel
// (or a local Postgres for development).
const g = globalThis as unknown as { __sql?: postgres.Sql; __migrated?: Promise<void> };

export function sql(): postgres.Sql {
  if (!g.__sql) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    const local = /localhost|127\.0\.0\.1/.test(url);
    g.__sql = postgres(url, { max: 5, idle_timeout: 20, ssl: local ? false : "require", prepare: false });
  }
  return g.__sql;
}

/** Create tables on first use (idempotent). */
export function ready(): Promise<void> {
  if (!g.__migrated) {
    const db = sql();
    g.__migrated = (async () => {
      await db`
        create table if not exists users (
          id serial primary key,
          email text not null unique,
          name text not null,
          password_hash text not null,
          role text not null default 'contributor',
          created_at timestamptz not null default now()
        )`;
      await db`
        create table if not exists submissions (
          id serial primary key,
          user_id integer not null references users(id),
          dataset_version text,
          target_type text not null,
          target_id text,
          target_label text,
          verdict text not null,
          reasons text[] not null default '{}',
          note text,
          sug_lat double precision,
          sug_lon double precision,
          sug_name_si text,
          sug_name_en text,
          sug_name_ta text,
          sug_stop_type text,
          sug_same_as text,
          snapshot jsonb,
          status text not null default 'open',
          admin_note text,
          reviewed_by integer references users(id),
          reviewed_at timestamptz,
          created_at timestamptz not null default now()
        )`;
      await db`
        create table if not exists events (
          id bigserial primary key,
          at timestamptz not null default now(),
          kind text not null,
          data jsonb,
          country text,
          device text
        )`;
      await db`create index if not exists events_kind_at on events(kind, at desc)`;
      // visit journeys (see /privacy): a per-tab visit code, a daily-changing visitor code, coarse place, device and source
      for (const col of ["visit_id", "visitor_day", "region", "city", "browser", "os", "source", "ref_domain", "utm_source", "utm_medium", "utm_campaign", "path"]) {
        await db.unsafe(`alter table events add column if not exists ${col} text`);
      }
      await db`create index if not exists events_visit on events(visit_id, at)`;
      await db`create index if not exists events_at on events(at desc)`;
      await db`create index if not exists submissions_status on submissions(status, created_at desc)`;
      await db`create index if not exists submissions_target on submissions(target_type, target_id)`;
      // community: profile visibility, comments, helpful votes, reports, notifications
      await db`alter table users add column if not exists public_profile boolean not null default true`;
      // profile photos: small square images (≤ 200 KB) stored in the row; avatar_v changes on every update (0 = none)
      await db`alter table users add column if not exists avatar bytea`;
      await db`alter table users add column if not exists avatar_type text`;
      await db`alter table users add column if not exists avatar_v integer not null default 0`;
      // admin user management: last active, suspend/mute, trusted reviewer badge, private note; every action is audited
      await db`alter table users add column if not exists last_seen timestamptz`;
      await db`alter table users add column if not exists suspended_at timestamptz`;
      await db`alter table users add column if not exists suspend_reason text`;
      await db`alter table users add column if not exists muted boolean not null default false`;
      await db`alter table users add column if not exists trusted boolean not null default false`;
      await db`alter table users add column if not exists admin_note text`;
      await db`
        create table if not exists admin_actions (
          id serial primary key,
          admin_id integer references users(id) on delete set null,
          user_id integer references users(id) on delete cascade,
          action text not null,
          detail text,
          created_at timestamptz not null default now()
        )`;
      await db`create index if not exists admin_actions_user on admin_actions(user_id, created_at desc)`;
      // Admin roles now live only in users.role (managed with `npm run admin`). Once, on the first start after
      // this change, accounts already registered with an ADMIN_EMAILS address are made admins; after that the
      // setting is ignored, so signing up with that address later grants nothing.
      await db`create table if not exists app_meta (key text primary key, value text, updated_at timestamptz not null default now())`;
      const moved = await db`insert into app_meta (key, value) values ('admin_emails_migrated', now()::text) on conflict (key) do nothing returning key`;
      if (moved.length) {
        const emails = (process.env.ADMIN_EMAILS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
        await db`update users set role = case when lower(email) = any(${emails}) then 'admin' else 'contributor' end`;
      }
      await db`
        create table if not exists avatar_reports (
          user_id integer not null references users(id) on delete cascade,
          reporter_id integer not null references users(id) on delete cascade,
          created_at timestamptz not null default now(),
          primary key (user_id, reporter_id)
        )`;
      await db`
        create table if not exists comments (
          id serial primary key,
          user_id integer not null references users(id),
          target_type text not null,
          target_id text not null,
          parent_id integer references comments(id),
          body text not null,
          status text not null default 'visible',
          created_at timestamptz not null default now()
        )`;
      await db`create index if not exists comments_target on comments(target_type, target_id, created_at)`;
      await db`
        create table if not exists comment_votes (
          comment_id integer not null references comments(id),
          user_id integer not null references users(id),
          created_at timestamptz not null default now(),
          primary key (comment_id, user_id)
        )`;
      await db`
        create table if not exists comment_reports (
          comment_id integer not null references comments(id),
          user_id integer not null references users(id),
          reason text,
          resolved boolean not null default false,
          created_at timestamptz not null default now(),
          primary key (comment_id, user_id)
        )`;
      await db`
        create table if not exists notifications (
          id serial primary key,
          user_id integer not null references users(id),
          kind text not null,
          title text not null,
          body text,
          link text,
          read boolean not null default false,
          created_at timestamptz not null default now()
        )`;
      await db`create index if not exists notifications_user on notifications(user_id, created_at desc)`;
      // announcements, missions and release credits
      await db`
        create table if not exists announcements (
          id serial primary key,
          title text not null,
          body text,
          link text,
          kind text not null default 'info',
          pinned boolean not null default false,
          expires_at timestamptz,
          created_by integer references users(id),
          created_at timestamptz not null default now()
        )`;
      await db`
        create table if not exists missions (
          id serial primary key,
          title text not null,
          description text,
          kind text not null,
          targets text[] not null default '{}',
          active boolean not null default true,
          created_by integer references users(id),
          created_at timestamptz not null default now()
        )`;
      await db`
        create table if not exists spotlight (
          month text primary key,
          user_id integer not null references users(id) on delete cascade,
          points integer not null default 0,
          note text,
          chosen_by integer references users(id),
          created_at timestamptz not null default now()
        )`;
      await db`
        create table if not exists releases (
          id serial primary key,
          version text not null unique,
          notes text,
          released_at timestamptz not null default now(),
          credits jsonb not null default '[]',
          created_by integer references users(id),
          created_at timestamptz not null default now()
        )`;
    })().catch((e) => { g.__migrated = undefined; throw e; });
  }
  return g.__migrated;
}
