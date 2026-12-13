"use client";

import { useState } from "react";
import { MdCheckCircle } from "react-icons/md";
import { Breadcrumb, Button, Card, Container, EmptyState, Price, Rating, SectionHeader, Skeleton } from "@/components/ui";
import { AddToBagButton, MiniProductCard, OptionSelector, ProductGallery, ReviewCard, WishlistButton } from "@/components/product";
import { categories } from "@/data/mock";
import { useProduct, useProducts, useReviews } from "@/hooks/useCatalog";
import type { Product } from "@/types";

function defaultOptions(p: Product): Record<string, string> {
  return Object.fromEntries((p.options ?? []).map((o) => [o.name, o.values[Math.min(3, o.values.length - 1)] ?? o.values[0]]));
}

function CompleteTheLook({ product }: { product: Product }) {
  // Suggest something from a different vertical.
  const { data } = useProducts({ vertical: product.vertical === "wigs" ? "jewelry" : "wigs", pageSize: 1 });
  const pick = data?.results[0];
  if (!pick) return null;
  return (
    <Card tone="low" padding="md">
      <h2 className="mb-gutter-sm text-label-md uppercase tracking-wider">Complete the Look</h2>
      <MiniProductCard
        product={pick}
        layout="inline"
        action={
          pick.options?.length ? (
            <Button variant="secondary" size="sm" href={`/products/${pick.slug}`}>
              View
            </Button>
          ) : (
            <AddToBagButton product={pick} variant="secondary" size="sm">
              + Add
            </AddToBagButton>
          )
        }
      />
    </Card>
  );
}

function ProductDetails({ product }: { product: Product }) {
  const [options, setOptions] = useState(() => defaultOptions(product));
  const category = categories.find((c) => c.slug === product.category);
  return (
    <div className="flex flex-col gap-gutter-lg lg:col-span-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-mono text-mono-sm uppercase tracking-wider text-secondary">SKU: {product.sku}</span>
          {product.inStock ? (
            <span className="inline-flex items-center gap-1 text-label-md text-success">
              <MdCheckCircle className="text-body-lg" aria-hidden /> In Stock · Ships Today
            </span>
          ) : (
            <span className="text-label-md text-error">Sold Out</span>
          )}
        </div>
        <h1 className="mt-gutter-xs font-display text-display-sm md:text-display-md">{product.name}</h1>
        <div className="mt-gutter-sm flex flex-wrap items-center gap-gutter-md">
          <Price amount={product.price} compareAt={product.compareAtPrice} size="xl" />
          {product.rating && <Rating value={product.rating} count={product.reviewCount} />}
        </div>
      </div>

      <p className="text-pretty text-body-md text-on-surface-variant">{product.description}</p>

      {product.options?.filter((o) => o.display !== "select").map((o) => (
        <OptionSelector key={o.name} option={o} value={options[o.name]} onChange={(v) => setOptions((s) => ({ ...s, [o.name]: v }))} />
      ))}
      {!!product.options?.some((o) => o.display === "select") && (
        <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
          {product.options
            .filter((o) => o.display === "select")
            .map((o) => (
              <OptionSelector key={o.name} option={o} value={options[o.name]} onChange={(v) => setOptions((s) => ({ ...s, [o.name]: v }))} />
            ))}
        </div>
      )}

      <div className="flex items-center gap-gutter-sm">
        <AddToBagButton product={product} options={options} showPrice size="lg" className="flex-1" />
        <WishlistButton productId={product.id} />
      </div>

      <CompleteTheLook product={product} />
      {category && <span className="sr-only">Category: {category.name}</span>}
    </div>
  );
}

export function ProductView({ slug }: { slug: string }) {
  const { data: product, isLoading } = useProduct(slug);
  const { data: reviews } = useReviews(slug);

  if (isLoading) {
    return (
      <Container className="grid grid-cols-1 gap-gutter-xl py-section lg:grid-cols-12">
        <Skeleton className="aspect-[4/5] lg:col-span-7" />
        <div className="flex flex-col gap-gutter-md lg:col-span-5">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-10 w-4/5" />
          <Skeleton className="h-6 w-1/4" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </Container>
    );
  }

  if (!product) {
    return (
      <Container className="py-section">
        <EmptyState title="Product not found" description="It may have sold out or moved." action={<Button href="/">Back to shop</Button>} />
      </Container>
    );
  }

  const category = categories.find((c) => c.slug === product.category);

  return (
    <Container className="py-section">
      <Breadcrumb
        className="mb-gutter-lg"
        items={[
          { label: "Home", href: "/" },
          ...(category ? [{ label: category.name, href: `/collections/${category.slug}` }] : []),
          { label: product.name },
        ]}
      />
      <section className="grid grid-cols-1 gap-gutter-xl border-b border-outline-variant pb-section lg:grid-cols-12">
        <ProductGallery images={product.images} alt={product.name} videoUrl={product.videoUrl} className="lg:col-span-7" />
        <ProductDetails key={product.id} product={product} />
      </section>

      <section className="pt-section">
        <SectionHeader
          title="Verified Buyer Photo Reviews"
          description="Real installations and daily wear feedback from our community."
          action={<Button variant="secondary" size="sm">Write a Review</Button>}
        />
        {reviews?.length ? (
          <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-3">
            {reviews.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
        ) : (
          <p className="text-body-md text-on-surface-variant">No reviews yet. Be the first to share yours.</p>
        )}
      </section>
    </Container>
  );
}
