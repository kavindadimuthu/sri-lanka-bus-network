import type { Metadata } from "next";
import { Suspense } from "react";
import Contributor from "@/components/Contributor";
import { Loading } from "@/components/ui";

export async function generateMetadata({ params }: PageProps<"/u/[id]">): Promise<Metadata> {
  const { id } = await params;
  const image = { url: `/api/card/${encodeURIComponent(id)}`, width: 1200, height: 630, alt: "Pathfinder LK contributor card" };
  return {
    title: "Contributor",
    openGraph: { title: "Pathfinder LK contributor", description: "Helping map every bus stop and route in Sri Lanka.", images: [image], siteName: "Pathfinder LK" },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}
export default function Page() {
  return <Suspense fallback={<Loading />}><Contributor /></Suspense>;
}
