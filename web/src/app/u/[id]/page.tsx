import type { Metadata } from "next";
import { Suspense } from "react";
import Contributor from "@/components/Contributor";
import { Loading } from "@/components/ui";

export const metadata: Metadata = { title: "Contributor" };
export default function Page() {
  return <Suspense fallback={<Loading />}><Contributor /></Suspense>;
}
