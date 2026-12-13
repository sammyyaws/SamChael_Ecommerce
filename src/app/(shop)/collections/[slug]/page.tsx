import { CollectionView } from "@/components/sections/CollectionView";
import { categories, verticals } from "@/data/mock";

export function generateStaticParams() {
  return [...new Set([...verticals.map((v) => v.id), ...categories.map((c) => c.slug)])].map((slug) => ({ slug }));
}

export default async function CollectionPage({ params }: PageProps<"/collections/[slug]">) {
  const { slug } = await params;
  return <CollectionView key={slug} slug={slug} />;
}
