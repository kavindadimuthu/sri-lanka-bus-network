import type { Metadata } from "next";
import Account from "@/components/Account";

export const metadata: Metadata = { title: "My contributions" };
export default function Page() {
  return <Account />;
}
