import type { Metadata } from "next";
import Releases from "@/components/Releases";

export const metadata: Metadata = { title: "Release credits" };
export default function Page() {
  return <Releases />;
}
