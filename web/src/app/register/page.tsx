import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/components/AuthForm";
import { Loading } from "@/components/ui";

export const metadata: Metadata = { title: "Create account" };
export default function Page() {
  return <Suspense fallback={<Loading />}><AuthForm mode="register" /></Suspense>;
}
