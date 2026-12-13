import { Suspense } from "react";
import { CollectionView } from "@/components/sections/CollectionView";
import { PageSkeleton } from "@/components/ui";
import { categories, verticals } from "@/data/mock";

export function generateStaticParams() {
  return [...new Set([...verticals.map((v) => v.id), ...categories.map((c) => c.slug)])].map((slug) => ({ slug }));
}

// Reading params inside Suspense lets navigation show the skeleton instantly.
async function Collection({ params }: { params: PageProps<"/collections/[slug]">["params"] }) {
  const { slug } = await params;
  return <CollectionView key={slug} slug={slug} />;
}

export default function CollectionPage({ params }: PageProps<"/collections/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton variant="grid" />}>
      <Collection params={params} />
    </Suspense>
  );
}
