import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentPageView } from "@/components/sections/content";
import { PageSkeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Information" };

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
