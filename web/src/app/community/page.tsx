import type { Metadata } from "next";
import Community from "@/components/CommunityPage";

export const metadata: Metadata = { title: "Community" };
export default function Page() {
  return <Community />;
}
