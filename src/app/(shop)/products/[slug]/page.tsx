import { Suspense } from "react";
import { ProductView } from "@/components/sections/ProductView";
import { PageSkeleton } from "@/components/ui";
import { products } from "@/data/mock";

// Pre-render known products; others render on demand.
export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

// Reading params inside Suspense lets navigation show the skeleton instantly.
async function Product({ params }: { params: PageProps<"/products/[slug]">["params"] }) {
  const { slug } = await params;
  return <ProductView slug={slug} />;
}

export default function ProductPage({ params }: PageProps<"/products/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <Product params={params} />
    </Suspense>
  );
}
