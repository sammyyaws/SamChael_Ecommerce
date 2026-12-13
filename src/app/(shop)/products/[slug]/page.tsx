import { ProductView } from "@/components/sections/ProductView";
import { products } from "@/data/mock";

// Pre-render known products; others render on demand once the API is live.
export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  return <ProductView slug={slug} />;
}
