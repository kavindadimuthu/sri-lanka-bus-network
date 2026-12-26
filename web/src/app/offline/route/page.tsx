import { Suspense } from "react";
import OfflineDetail from "@/components/OfflineDetail";
import { Loading } from "@/components/ui";

export default function Page() {
  return <Suspense fallback={<Loading />}><OfflineDetail kind="route" /></Suspense>;
}
