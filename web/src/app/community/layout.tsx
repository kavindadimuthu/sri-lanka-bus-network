import { Suspense } from "react";
import CommunityTabs from "@/components/CommunityTabs";
import { Container } from "@/components/ui";

export default function Layout({ children }: LayoutProps<"/community">) {
  return (
    <>
      <Container className="pt-6"><Suspense fallback={<div className="h-10" />}><CommunityTabs /></Suspense></Container>
      {children}
    </>
  );
}
