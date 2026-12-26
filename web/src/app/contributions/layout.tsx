import { Suspense } from "react";
import ContributionsHeader from "@/components/ContributionsHeader";
import { Container } from "@/components/ui";

export default function Layout({ children }: LayoutProps<"/contributions">) {
  return (
    <Container className="py-6 space-y-5">
      <Suspense fallback={<div className="h-28" />}><ContributionsHeader /></Suspense>
      {children}
    </Container>
  );
}
