import type { Metadata } from "next";
import Admin from "@/components/Admin";

export const metadata: Metadata = { title: "Admin: contributions" };
export default function Page() {
  return <Admin />;
}
