"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { track } from "@/lib/track";

/** One page_view per page shown (path only, no query string). */
export default function PageTracker() {
  const path = usePathname();
  useEffect(() => { if (path) track("page_view", { path }); }, [path]);
  return null;
}
