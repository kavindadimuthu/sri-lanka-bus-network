import type { Metadata } from "next";
import Moderation from "@/components/Moderation";

export const metadata: Metadata = { title: "Comment moderation" };
export default function Page() {
  return <Moderation />;
}
