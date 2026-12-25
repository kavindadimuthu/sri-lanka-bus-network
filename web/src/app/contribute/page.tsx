import type { Metadata } from "next";
import { Suspense } from "react";
import ContributeForm from "@/components/ContributeForm";
import { Loading } from "@/components/ui";

export const metadata: Metadata = { title: "Contribute" };
export default function Page() {
  return <Suspense fallback={<Loading />}><ContributeForm /></Suspense>;
}
