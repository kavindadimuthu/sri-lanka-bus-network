"use client";
import { useEffect } from "react";
import { reportAssets, startPwa, usePwa } from "@/lib/pwa";
import { usePathname } from "next/navigation";

/** Starts the service worker and shows a slim banner while the device is offline. */
export default function PwaClient() {
  const path = usePathname();
  useEffect(() => { startPwa(); }, []);
  useEffect(() => { const t = setTimeout(reportAssets, 5000); return () => clearTimeout(t); }, [path]);
  const { online } = usePwa();
  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-0 z-[1500] bg-navy px-4 py-2.5 text-center text-[0.8125rem] font-semibold text-white print:hidden">
      You&apos;re offline. Saved routes, stops and the trip finder still work; maps show only areas you&apos;ve viewed.
    </div>
  );
}
