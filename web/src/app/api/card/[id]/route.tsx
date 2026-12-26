import { ImageResponse } from "next/og";
import { ready, sql } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { allBadges, monthLabel, spotlightMonths, userStats } from "@/lib/server/community";
import Medal from "@/components/Medal";

// Shareable badge card: /api/card/<id> (1200×630, link previews) or ?size=square (1080×1080, stories and status).
// Hidden profiles only render for their owner.

const COLORS = ["#1b55b2", "#0f766e", "#7c3aed", "#b45309", "#be185d", "#15803d", "#0369a1", "#9333ea", "#c2410c", "#4338ca"];
function color(name: string) { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; }
function initials(name: string) { const p = name.trim().split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+/u, "")).filter((w) => /^[\p{L}\p{N}]/u.test(w)); return ((p[0]?.[0] || "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase(); }

// The built-in font has no Sinhala or Tamil letters. Fonts are fetched once per server instance.
const fontCache = new Map<string, Promise<ArrayBuffer | null>>();
function googleFont(family: string, weight: number): Promise<ArrayBuffer | null> {
  const key = `${family}:${weight}`;
  if (!fontCache.has(key)) fontCache.set(key, (async () => {
    try {
      const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}`)).text();
      const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
      return url ? await (await fetch(url)).arrayBuffer() : null;
    } catch { return null; }
  })());
  return fontCache.get(key)!;
}
const SCRIPTS: [RegExp, string][] = [[/[඀-෿]/, "Noto Sans Sinhala"], [/[஀-௿]/, "Noto Sans Tamil"]];
type Font = { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" };

export async function GET(req: Request, ctx: RouteContext<"/api/card/[id]">) {
  const uid = Number((await ctx.params).id);
  const square = new URL(req.url).searchParams.get("size") === "square";
  if (!Number.isInteger(uid)) return new Response("Not found", { status: 404 });
  await ready();
  const [s] = await userStats({ userId: uid });
  if (!s || (!s.public_profile && (await currentUser())?.id !== uid)) return new Response("This profile is not public.", { status: 404 });
  const [badges, months, all, [{ n: comments }], [pic]] = await Promise.all([
    allBadges(s), spotlightMonths(uid),
    s.points > 0 ? userStats({ publicOnly: true }) : Promise.resolve([]),
    sql()`select count(*)::int as n from comments where user_id = ${uid} and status = 'visible'`,
    sql()`select avatar, avatar_type from users where id = ${uid} and avatar_v > 0`,
  ]);
  const photo = pic?.avatar && /^image\/(jpeg|png)$/.test(pic.avatar_type || "") ? `data:${pic.avatar_type || "image/jpeg"};base64,${Buffer.from(pic.avatar).toString("base64")}` : null;
  const rank = s.points > 0 ? all.findIndex((u) => u.user_id === uid) + 1 || null : null;

  // Passing any font replaces the built-in one, so with a Sinhala/Tamil name add Noto Sans for the rest of the card.
  const fonts: Font[] = [];
  let nameFont: string | undefined;
  const script = SCRIPTS.find(([re]) => re.test(s.name));
  if (script) {
    const [sc, l4, l7] = await Promise.all([googleFont(script[1], 700), googleFont("Noto Sans", 400), googleFont("Noto Sans", 700)]);
    if (sc && l4 && l7) {
      fonts.push({ name: "Noto Sans", data: l4, weight: 400, style: "normal" }, { name: "Noto Sans", data: l7, weight: 700, style: "normal" },
        { name: script[1], data: sc, weight: 700, style: "normal" });
      nameFont = `${script[1]}, Noto Sans`;
    }
  }

  const W = square ? 1080 : 1200, H = square ? 1080 : 630;
  const since = new Date(s.joined).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const stats: [string, number][] = [["Corrections", s.fixes], ["Reports", s.flags], ["Confirmed", s.confirms], ["Comments", comments]];
  const shown = badges.filter((b) => b.id !== "month").slice(0, square ? 6 : 5);
  const nameSize = s.name.length > 22 ? (square ? 60 : 52) : (square ? 80 : 66);
  const flex = { display: "flex" } as const;
  const nf = nameFont ? { fontFamily: nameFont } : {};

  const ribbon = months.length ? (
    <div style={{ ...flex, alignItems: "center", flexShrink: 0, padding: "6px 18px 6px 8px", borderRadius: 999, background: "#fbbf24", color: "#3b2a00", fontSize: 22, fontWeight: 700 }}>
      <div style={{ ...flex, marginRight: 10 }}><Medal id="month" size={34} /></div>Contributor of the month · {monthLabel(months[0])}
    </div>
  ) : null;
  const D = square ? 180 : 140;
  const avatar = photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} width={D} height={D} alt="" style={{ flexShrink: 0, width: D, height: D, borderRadius: 999, border: "6px solid rgba(255,255,255,0.75)", objectFit: "cover" }} />
  ) : (
    <div style={{ ...flex, alignItems: "center", justifyContent: "center", flexShrink: 0, width: square ? 180 : 140, height: square ? 180 : 140, borderRadius: 999,
      background: color(s.name), border: "6px solid rgba(255,255,255,0.75)", fontSize: square ? 72 : 56, fontWeight: 700, ...nf }}>{initials(s.name)}</div>
  );
  const points = (
    <div style={{ ...flex, flexDirection: "column", alignItems: "center", flexShrink: 0, padding: square ? "22px 40px" : "16px 28px", borderRadius: 24, background: "white", color: "#10294f" }}>
      <div style={{ ...flex, fontSize: square ? 76 : 60, fontWeight: 700, lineHeight: 1 }}>{s.points}</div>
      <div style={{ ...flex, fontSize: 20, color: "#5b6b85" }}>points</div>
    </div>
  );
  const who = (
    <div style={{ ...flex, flexDirection: "column", flexGrow: 1, flexShrink: 1 }}>
      <div style={{ ...flex, fontSize: nameSize, fontWeight: 700, letterSpacing: nameFont ? 0 : -2, lineHeight: 1.15, ...nf }}>{s.name}</div>
      <div style={{ ...flex, alignItems: "center", gap: 14, marginTop: 12, fontSize: 24, color: "#dbe8ff" }}>
        <span>Contributor since {since}</span>
        {rank && <span style={{ ...flex, padding: "2px 12px", borderRadius: 8, background: "rgba(255,255,255,0.16)", color: "white" }}>#{rank} on the leaderboard</span>}
      </div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", ...flex, flexDirection: "column", padding: square ? 64 : 52, color: "white",
        background: "linear-gradient(135deg, #0d2247 0%, #15326a 45%, #2059b8 100%)", fontFamily: fonts.length ? "Noto Sans" : "sans-serif" }}>
        <div style={{ ...flex, alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
          <div style={{ ...flex, alignItems: "center", gap: 14 }}>
            <div style={{ ...flex, alignItems: "center", justifyContent: "center", width: 48, height: 48, borderRadius: 12, background: "white", color: "#10294f", fontSize: 32, fontWeight: 700 }}>P</div>
            <div style={{ ...flex, fontSize: 30, fontWeight: 700 }}>Pathfinder<span style={{ color: "#7fb0ff", marginLeft: 8 }}>LK</span></div>
          </div>
          {ribbon && !square ? ribbon : <div style={{ ...flex, fontSize: 22, color: "#bcd3ff" }}>Community contributor</div>}
        </div>

        {square ? (
          <div style={{ ...flex, flexDirection: "column", flexShrink: 0, gap: 32, marginTop: 56 }}>
            {ribbon && <div style={flex}>{ribbon}</div>}
            <div style={{ ...flex, alignItems: "center", justifyContent: "space-between" }}>{avatar}{points}</div>
            {who}
          </div>
        ) : (
          <div style={{ ...flex, alignItems: "center", flexShrink: 0, gap: 36, marginTop: 48 }}>{avatar}{who}{points}</div>
        )}

        <div style={{ ...flex, flexShrink: 0, gap: 14, marginTop: square ? 48 : 36 }}>
          {stats.map(([k, v]) => (
            <div key={k} style={{ ...flex, flexDirection: "column", flex: 1, padding: "14px 20px", borderRadius: 18, background: "rgba(255,255,255,0.1)" }}>
              <div style={{ ...flex, fontSize: 40, fontWeight: 700 }}>{v}</div>
              <div style={{ ...flex, fontSize: 20, color: "#bcd3ff" }}>{k}</div>
            </div>
          ))}
        </div>

        {shown.length > 0 && (
          <div style={{ ...flex, flexWrap: "wrap", flexShrink: 0, gap: 12, marginTop: square ? 40 : 28 }}>
            {shown.map((b) => (
              <div key={b.id} style={{ ...flex, alignItems: "center", gap: 10, padding: "6px 18px 6px 6px", borderRadius: 999, background: "rgba(255,255,255,0.92)", color: "#10294f", fontSize: 22, fontWeight: 700 }}>
                <Medal id={b.id} size={40} /><span>{b.label}</span>
              </div>
            ))}
          </div>
        )}

        <div style={{ ...flex, justifyContent: "space-between", alignItems: "flex-end", marginTop: "auto", fontSize: 22, color: "#bcd3ff" }}>
          <span style={{ ...flex, maxWidth: square ? 560 : 700 }}>Helping map every bus stop and route in Sri Lanka</span>
          <span style={{ ...flex, color: "white", fontWeight: 700 }}>pathfinder-lk.vercel.app/u/{uid}</span>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: fonts.length ? fonts : undefined, headers: { "cache-control": s.public_profile ? "public, max-age=300, s-maxage=600" : "private, no-store" } },
  );
}
