import type { Metadata } from "next";
import Admin from "@/components/Admin";

export const metadata: Metadata = { title: "Review contributions" };
export default function Page() {
  return <Admin />;
}
