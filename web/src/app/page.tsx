import { Suspense } from "react";
import Planner from "@/components/Planner";

export default function Home() {
  return (
    <Suspense fallback={<div className="p-8 text-slate-500">Loading…</div>}>
      <Planner />
    </Suspense>
  );
}
