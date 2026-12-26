import type { Metadata } from "next";
import MyContributions from "@/components/MyContributions";

export const metadata: Metadata = { title: "My contributions" };
export default function Page() {
  return <MyContributions />;
}
