import type { Metadata } from "next";
import Insights from "@/components/Insights";

export const metadata: Metadata = { title: "Admin: insights" };
export default function Page() {
  return <Insights />;
}
