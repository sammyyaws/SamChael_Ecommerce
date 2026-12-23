import type { Metadata } from "next";
import { Suspense } from "react";
import { CollectionView } from "@/components/sections/CollectionView";
import { PageSkeleton } from "@/components/ui";
import { categories, verticals } from "@/data/mock";

export function generateStaticParams() {
  return [...new Set([...verticals.map((v) => v.id), ...categories.map((c) => c.slug)])].map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/collections/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = categories.find((c) => c.slug === slug);
  const vertical = verticals.find((v) => v.id === slug);
  const name = category?.name ?? vertical?.label ?? "Collection";
  const description = category ? `Shop ${category.name.toLowerCase()}: ${category.tagline}.` : `Shop SamChael ${name.toLowerCase()}.`;
  return { title: name, description, alternates: { canonical: `/collections/${slug}` }, openGraph: { title: name, description, url: `/collections/${slug}` } };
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
