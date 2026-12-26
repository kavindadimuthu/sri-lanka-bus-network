import type { Metadata } from "next";
import { Suspense } from "react";
import UserAdmin from "@/components/UserAdmin";
import { Loading } from "@/components/ui";

export const metadata: Metadata = { title: "User" };
export default function Page() {
  return <Suspense fallback={<Loading />}><UserAdmin /></Suspense>;
}
