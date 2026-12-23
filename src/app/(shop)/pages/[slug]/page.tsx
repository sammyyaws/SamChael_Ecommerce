import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentPageView } from "@/components/sections/content";
import { PageSkeleton } from "@/components/ui";

const TITLES: Record<string, string> = { about: "About Us", delivery: "Delivery & Pickup", privacy: "Privacy Policy", terms: "Terms of Service" };

// The standard pages are pre-rendered; pages added later in the dashboard render on demand.
export function generateStaticParams() {
  return Object.keys(TITLES).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/pages/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: TITLES[slug] ?? "Information", alternates: { canonical: `/pages/${slug}` } };
}

async function View({ params }: { params: PageProps<"/pages/[slug]">["params"] }) {
  const { slug } = await params;
  return <ContentPageView slug={slug} />;
}

export default function ContentPage({ params }: PageProps<"/pages/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <View params={params} />
    </Suspense>
  );
}
