import { Suspense } from "react";
import StopDetail from "@/components/StopDetail";
import { Loading } from "@/components/ui";

export default function Page() {
  return <Suspense fallback={<Loading />}><StopDetail /></Suspense>;
}
