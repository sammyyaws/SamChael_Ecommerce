import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { ProductView } from "@/components/sections/ProductView";
import { PageSkeleton } from "@/components/ui";
import { siteConfig } from "@/config/site";
import { products } from "@/data/mock";
import { getProduct } from "@/services/catalog";

// Pre-render known products; others render on demand.
export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

/** Product data for metadata and structured data, cached so it doesn't hold up the page. */
async function loadProduct(slug: string) {
  "use cache";
  cacheLife("hours");
  try {
    return await getProduct(slug);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await loadProduct(slug);
  if (!product) return { title: "Product" };
  const description = (product.description || product.specs).slice(0, 160);
  return {
    title: product.name,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: { title: product.name, description, url: `/products/${product.slug}`, images: product.images.slice(0, 1) },
  };
}

/** Lets search engines show price, stock and rating with the product. */
async function ProductJsonLd({ slug }: { slug: string }) {
  const product = await loadProduct(slug);
  if (!product) return null;
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description,
    image: product.images,
    category: product.category,
    brand: { "@type": "Brand", name: siteConfig.name },
    offers: {
      "@type": "Offer",
      url: `${siteConfig.url}/products/${product.slug}`,
      price: product.price,
      priceCurrency: siteConfig.currency,
      availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
    ...(product.rating && product.reviewCount
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: product.rating, reviewCount: product.reviewCount } }
      : {}),
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

// Reading params inside Suspense lets navigation show the skeleton instantly.
async function Product({ params }: { params: PageProps<"/products/[slug]">["params"] }) {
  const { slug } = await params;
  return (
    <>
      <ProductJsonLd slug={slug} />
      <ProductView slug={slug} />
    </>
  );
}

export default function ProductPage({ params }: PageProps<"/products/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <Product params={params} />
    </Suspense>
  );
}
