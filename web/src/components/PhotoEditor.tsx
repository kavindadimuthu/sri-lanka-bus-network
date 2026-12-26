"use client";
import { useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import { fetchMe } from "@/lib/me";

const OUT = 256; // saved photo is OUT×OUT
const VIEW = 288; // crop box on screen

/** Profile photo: pick an image, drag and zoom to crop a square, save (shrunk to 256×256 in the browser). */
export default function PhotoEditor({ name, photo }: { name: string; photo: string | null | undefined }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // scale so the image covers the crop box at zoom 1
  const base = img ? VIEW / Math.min(img.naturalWidth, img.naturalHeight) : 1;
  const w = img ? img.naturalWidth * base * zoom : 0, h = img ? img.naturalHeight * base * zoom : 0;
  const clamp = (o: { x: number; y: number }) => ({ x: Math.min(0, Math.max(VIEW - w, o.x)), y: Math.min(0, Math.max(VIEW - h, o.y)) });
  const pos = clamp(off);

  useEffect(() => {
    if (!img) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setImg(null); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [img]);

  function pick(f: File | undefined) {
    setErr("");
    if (!f) return;
    if (!/^image\//.test(f.type)) { setErr("Choose an image file."); return; }
    if (f.size > 15 * 1024 * 1024) { setErr("That image is very large. Choose one under 15 MB."); return; }
    const url = URL.createObjectURL(f);
    const i = new Image();
    i.onload = () => {
      const b = VIEW / Math.min(i.naturalWidth, i.naturalHeight);
      setZoom(1); setOff({ x: (VIEW - i.naturalWidth * b) / 2, y: (VIEW - i.naturalHeight * b) / 2 }); setImg(i);
    };
    i.onerror = () => setErr("That image couldn't be opened. Try a JPEG or PNG.");
    i.src = url;
  }

  function zoomTo(z: number) {
    // keep the centre of the crop box fixed while zooming
    const cx = (VIEW / 2 - pos.x) / zoom, cy = (VIEW / 2 - pos.y) / zoom;
    setZoom(z); setOff({ x: VIEW / 2 - cx * z, y: VIEW / 2 - cy * z });
  }

  async function save() {
    if (!img) return;
    setBusy(true); setErr("");
    try {
      const c = document.createElement("canvas");
      c.width = c.height = OUT;
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      const s = OUT / VIEW;
      ctx.drawImage(img, pos.x * s, pos.y * s, w * s, h * s);
      // JPEG: small at 256×256 and readable everywhere, including the share-card renderer (which can't draw WebP)
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.88));
      if (!blob) throw new Error("Couldn't prepare the photo.");
      const r = await fetch("/api/me/avatar", { method: "PUT", headers: { "content-type": blob.type }, body: blob });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Upload failed.");
      URL.revokeObjectURL(img.src);
      setImg(null);
      await fetchMe(true);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }

  async function remove() {
    if (!confirm("Remove your profile photo?")) return;
    setBusy(true);
    await fetch("/api/me/avatar", { method: "DELETE" }).catch(() => {});
    await fetchMe(true);
    setBusy(false);
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button type="button" onClick={() => file.current?.click()} className="group relative rounded-full" aria-label={photo ? "Change profile photo" : "Upload profile photo"}>
        <Avatar name={name} size={84} ring photo={photo} />
        <span className="absolute inset-0 grid place-items-center rounded-full bg-black/45 text-[0.75rem] font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">{photo ? "Change" : "Add photo"}</span>
      </button>
      <div className="flex gap-2 text-[0.75rem] font-semibold">
        <button type="button" className="text-white/90 underline-offset-2 hover:underline" onClick={() => file.current?.click()}>{photo ? "Change photo" : "Upload photo"}</button>
        {photo && <button type="button" className="text-white/70 underline-offset-2 hover:underline" onClick={remove} disabled={busy}>Remove</button>}
      </div>
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      {err && !img && <p className="max-w-[12rem] rounded-lg bg-red-50 px-2 py-1 text-center text-[0.75rem] text-red-700">{err}</p>}

      {img && (
        <div role="dialog" aria-modal="true" aria-label="Crop your photo" className="fixed inset-0 z-[100] grid place-items-center bg-black/55 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setImg(null); }}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-ink shadow-2xl">
            <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Crop your photo</h2>
            <p className="text-[0.8125rem] text-muted">Drag to move, use the slider to zoom. It shows as a circle; it&apos;s public on your community profile.</p>
            <div className="relative mx-auto mt-3 touch-none select-none overflow-hidden rounded-xl bg-paper" style={{ width: VIEW, height: VIEW, maxWidth: "100%" }}
              onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y }; }}
              onPointerMove={(e) => { const d = drag.current; if (d) setOff(clamp({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y })); }}
              onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
              onWheel={(e) => zoomTo(Math.min(4, Math.max(1, zoom - e.deltaY / 500)))}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.src} alt="" draggable={false} className="pointer-events-none absolute max-w-none" style={{ left: pos.x, top: pos.y, width: w, height: h }} />
              <div className="pointer-events-none absolute inset-0 rounded-xl" style={{ boxShadow: `0 0 0 ${VIEW}px rgba(0,0,0,0.45)`, borderRadius: "50%" }} />
              <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/90" />
            </div>
            <label className="mt-3 flex items-center gap-3 text-[0.8125rem] text-muted">Zoom
              <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => zoomTo(Number(e.target.value))} className="flex-1 accent-[#1b55b2]" />
            </label>
            {err && <p className="mt-2 rounded-lg bg-red-50 p-2 text-[0.8125rem] text-red-700">{err}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setImg(null)}>Cancel</button>
              <button type="button" className="btn-primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save photo"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
