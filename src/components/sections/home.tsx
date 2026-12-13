"use client";

import Image from "next/image";
import { useState } from "react";
import { Button, Chip, Container, Eyebrow, SectionHeader, Skeleton, Stat } from "@/components/ui";
import { BundleCard, CategoryCard, ProductGrid, ReviewCard } from "@/components/product";
import { useBundles, useCategories, useProducts, useReviews } from "@/hooks/useCatalog";
import { formatPrice } from "@/lib/utils";
import type { Vertical } from "@/types";

/* ---------- Hero ---------- */
export interface HeroProps {
  eyebrow: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  primaryCta: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  stats?: { value: string; label: string }[];
  featured?: { label: string; price: number };
}

export function Hero({ eyebrow, title, description, image, imageAlt, primaryCta, secondaryCta, stats, featured }: HeroProps) {
  return (
    <section className="border-b border-outline-variant">
      <Container className="grid grid-cols-1 items-center gap-gutter-xl py-section lg:grid-cols-12">
        <div className="flex flex-col items-start gap-gutter-lg lg:col-span-6 lg:pr-gutter-xl">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="text-balance font-display text-display-sm md:text-display-md xl:text-display-lg">{title}</h1>
          <p className="max-w-prose text-pretty text-body-lg text-on-surface-variant">{description}</p>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <Button size="lg" href={primaryCta.href}>
              {primaryCta.label}
            </Button>
            {secondaryCta && (
              <Button size="lg" variant="secondary" href={secondaryCta.href}>
                {secondaryCta.label}
              </Button>
            )}
          </div>
          {stats && (
            <div className="grid w-full grid-cols-3 gap-gutter-lg border-t border-outline-variant pt-gutter-md">
              {stats.map((s) => (
                <Stat key={s.label} {...s} />
              ))}
            </div>
          )}
        </div>
        <div className="lg:col-span-6">
          <div className="relative aspect-[4/5] overflow-hidden rounded-sm border border-outline-variant bg-surface-container-low">
            <Image src={image} alt={imageAlt} fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
          </div>
          {featured && (
            <div className="mt-gutter-md flex items-center justify-between gap-gutter-md text-body-sm text-on-surface-variant">
              <span>{featured.label}</span>
              <span className="font-mono text-mono-md tabular-nums text-on-surface">Set {formatPrice(featured.price)}</span>
            </div>
          )}
        </div>
      </Container>
    </section>
  );
}

/* ---------- CategoryShowcase ---------- */
export function CategoryShowcase({
  title = "Shop by Category",
  description = "Five signature verticals tailored for effortless daily styling.",
}: {
  title?: string;
  description?: string;
}) {
  const { data, isLoading } = useCategories();
  return (
    <section className="border-b border-outline-variant bg-surface-container-low py-section">
      <Container>
        <SectionHeader title={title} description={description} action={<Button variant="link" href="/collections/wigs">View All Collections</Button>} />
        <div className="grid grid-cols-2 gap-gutter-sm sm:grid-cols-3 sm:gap-gutter-lg lg:grid-cols-5">
          {isLoading
            ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="aspect-[4/5]" />)
            : data?.map((c) => <CategoryCard key={c.slug} category={c} />)}
        </div>
      </Container>
    </section>
  );
}

/* ---------- FeaturedProducts: chip-filtered product rail ---------- */
const trendingFilters: { value: Vertical | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "wigs", label: "Wigs" },
  { value: "jewelry", label: "Jewelry & Watches" },
  { value: "bags", label: "Bags" },
];

export function FeaturedProducts({
  title = "Trending & Best Sellers",
  description = "Most-loved pieces across wigs, fine jewelry, and leather goods.",
  limit = 4,
}: {
  title?: string;
  description?: string;
  limit?: number;
}) {
  const [vertical, setVertical] = useState<Vertical | "all">("all");
  const { data, isFetching } = useProducts({
    vertical: vertical === "all" ? undefined : vertical,
    sort: "popularity",
    pageSize: limit,
  });
  return (
    <section className="border-b border-outline-variant py-section">
      <Container>
        <SectionHeader
          title={title}
          description={description}
          action={trendingFilters.map((f) => (
            <Chip key={f.value} selected={f.value === vertical} onClick={() => setVertical(f.value)}>
              {f.label}
            </Chip>
          ))}
        />
        <ProductGrid products={data?.results} loading={isFetching} columns={4} skeletonCount={limit} />
      </Container>
    </section>
  );
}

/* ---------- ShopTheLook: bundle + testimonial ---------- */
export function ShopTheLook() {
  const { data: bundles } = useBundles();
  const { data: reviews } = useReviews();
  const bundle = bundles?.[0];
  const review = reviews?.find((r) => r.image) ?? reviews?.[0];
  return (
    <section id="bundles" className="scroll-mt-24 bg-surface-container-low py-section">
      <Container className="grid grid-cols-1 items-stretch gap-gutter-xl lg:grid-cols-12">
        <div className="lg:col-span-7">{bundle ? <BundleCard bundle={bundle} className="h-full" /> : <Skeleton className="h-96" />}</div>
        <div className="lg:col-span-5">
          {review ? (
            <ReviewCard
              review={review}
              variant="feature"
              eyebrow="Verified Client Story"
              className="h-full"
              footerAction={<Button variant="link" href="/reviews">Read All Reviews</Button>}
            />
          ) : (
            <Skeleton className="h-96" />
          )}
        </div>
      </Container>
    </section>
  );
}
