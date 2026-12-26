import type { Metadata } from "next";
import Missions from "@/components/Missions";

export const metadata: Metadata = { title: "Missions" };
export default function Page() {
  return <Missions />;
}
