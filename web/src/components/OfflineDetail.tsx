"use client";
import { useSearchParams } from "next/navigation";
import RouteDetail from "@/components/RouteDetail";
import StopDetail from "@/components/StopDetail";
import { unsafeId } from "@/lib/data";

/** Offline stand-ins for /routes/<id> and /stops/<id>: the service worker redirects here with ?id=…
 *  when the real page was never saved, and these pages render from the saved data files. */
export default function OfflineDetail({ kind }: { kind: "route" | "stop" }) {
  const id = useSearchParams().get("id") || "";
  return kind === "route" ? <RouteDetail routeId={unsafeId(id)} /> : <StopDetail stopId={id} />;
}
