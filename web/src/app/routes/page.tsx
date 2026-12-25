import type { Metadata } from "next";
import { Suspense } from "react";
import RouteDirectory from "@/components/RouteDirectory";
import { Loading } from "@/components/ui";

export const metadata: Metadata = { title: "All bus routes" };
export default function Page() {
  return <Suspense fallback={<Loading />}><RouteDirectory /></Suspense>;
}
