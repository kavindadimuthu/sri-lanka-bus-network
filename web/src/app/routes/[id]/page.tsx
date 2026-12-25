import { Suspense } from "react";
import RouteDetail from "@/components/RouteDetail";
import { Loading } from "@/components/ui";

export default function Page() {
  return <Suspense fallback={<Loading />}><RouteDetail /></Suspense>;
}
