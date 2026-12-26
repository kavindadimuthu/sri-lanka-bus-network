"use client";
import { useState } from "react";
import { Copy, Download, Share2 } from "@/components/icons";

/** Preview, download and share a contributor's badge card (image made by /api/card/<id>). */
export default function ShareCard({ userId, name, mine, hidden = false }: { userId: number; name: string; mine: boolean; hidden?: boolean }) {
  const [size, setSize] = useState<"wide" | "square">("wide");
  const [v] = useState(() => Date.now()); // fresh image each visit (points change)
  const [msg, setMsg] = useState("");
  const src = `/api/card/${userId}?${size === "square" ? "size=square&" : ""}v=${v}`;
  const page = `${location.origin}/u/${userId}`;
  const file = `pathfinder-lk-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "contributor"}-${size}.png`;
  const text = mine ? "I'm helping map every bus stop and route in Sri Lanka on Pathfinder LK." : `${name} is helping map every bus stop and route in Sri Lanka on Pathfinder LK.`;
  const flash = (t: string) => { setMsg(t); setTimeout(() => setMsg(""), 1800); };

  async function share() {
    try {
      const blob = await (await fetch(src)).blob();
      const f = new File([blob], file, { type: "image/png" });
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: "Pathfinder LK", text: `${text} ${page}` });
      else if (navigator.share) await navigator.share({ title: "Pathfinder LK", text, url: page });
      else { await navigator.clipboard.writeText(page); flash("Link copied"); }
    } catch { /* cancelled */ }
  }

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">{mine ? "Share your card" : "Contributor card"}</h2>
        <div className="flex rounded-xl bg-paper p-1 text-[0.8125rem] font-semibold">
          {(["wide", "square"] as const).map((k) => (
            <button key={k} onClick={() => setSize(k)} className={`rounded-lg px-3 py-1 ${size === k ? "bg-white text-ink shadow-sm" : "text-muted"}`}>{k === "wide" ? "Wide" : "Square"}</button>
          ))}
        </div>
      </div>
      {hidden && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[0.8125rem] text-amber-800">Your profile is hidden, so only you can see this card. Turn on &ldquo;Show me in the community&rdquo; on your profile before sharing it.</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={src} src={src} alt={`${name}'s Pathfinder LK contributor card`} className={`mt-3 w-full rounded-xl border border-line bg-navy ${size === "square" ? "mx-auto max-w-sm aspect-square" : "aspect-[1200/630]"}`} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-primary" onClick={share}><Share2 size={16} />Share</button>
        <a className="btn-ghost" href={src} download={file}><Download size={16} />Download image</a>
        <button className="btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(page); flash("Link copied"); } catch { /* ignore */ } }}><Copy size={16} />{msg || "Copy profile link"}</button>
      </div>
      <p className="mt-2 text-[0.75rem] text-soft">Wide fits link previews and posts; square fits WhatsApp status and stories. Shared profile links show the card automatically.</p>
    </section>
  );
}
