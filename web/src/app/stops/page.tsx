import type { Metadata } from "next";
import { Suspense } from "react";
import StopDirectory from "@/components/StopDirectory";
import { Loading } from "@/components/ui";

export const metadata: Metadata = { title: "All bus stops" };
export default function Page() {
  return <Suspense fallback={<Loading />}><StopDirectory /></Suspense>;
}
