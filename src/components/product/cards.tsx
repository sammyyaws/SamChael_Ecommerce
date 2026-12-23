import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { MdArrowForward } from "react-icons/md";
import { Card, Price, Rating } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { Category, Product, Review } from "@/types";

/* ---------- CategoryCard ---------- */
export function CategoryCard({ category, className }: { category: Category; className?: string }) {
  return (
    <Link
      href={`/collections/${category.slug}`}
      className={cn(
        "group flex flex-col overflow-hidden rounded-sm border border-outline-variant bg-surface-container-lowest transition-colors hover:border-primary",
        className,
      )}
    >
      <div className="relative aspect-square overflow-hidden bg-surface-container">
        <Image
          src={category.image}
          alt={category.name}
          fill
          sizes="(min-width: 1024px) 20vw, 50vw"
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
      <div className="flex items-center justify-between gap-gutter-sm p-gutter-md">
        <div>
          <h3 className="text-title-md text-on-surface">{category.name}</h3>
          <p className="text-body-sm text-on-surface-variant">{category.tagline}</p>
        </div>
        <MdArrowForward className="shrink-0 text-title-md text-on-surface-variant group-hover:text-primary" aria-hidden />
      </div>
    </Link>
  );
}

/* ---------- MiniProductCard: bundles, cross-sells, small lists ---------- */
export interface MiniProductCardProps {
  product: Product;
  layout?: "stacked" | "inline";
  action?: ReactNode;
  className?: string;
}
export function MiniProductCard({ product, layout = "stacked", action, className }: MiniProductCardProps) {
  const href = `/products/${product.slug}`;
  if (layout === "inline") {
    return (
      <div className={cn("flex items-center justify-between gap-gutter-md", className)}>
        <Link href={href} className="flex items-center gap-gutter-sm">
          <div className="relative size-14 shrink-0 overflow-hidden rounded-sm border border-outline-variant">
            <Image src={product.images[0]} alt={product.name} fill sizes="56px" className="object-cover" />
          </div>
          <div>
            <p className="text-title-md text-on-surface">{product.name}</p>
            <Price amount={product.price} size="sm" className="text-on-surface-variant" />
          </div>
        </Link>
        {action}
      </div>
    );
  }
  return (
    <Card tone="low" padding="none" className={cn("p-gutter-sm", className)}>
      <Link href={href} className="block">
        <div className="relative mb-gutter-xs aspect-square overflow-hidden rounded-sm">
          <Image src={product.images[0]} alt={product.name} fill sizes="200px" className="object-cover" />
        </div>
        <p className="text-label-md text-on-surface">{product.name}</p>
        <Price amount={product.price} size="sm" className="text-on-surface-variant" />
      </Link>
    </Card>
  );
}

/* ---------- ReviewCard ---------- */
export interface ReviewCardProps {
  review: Review;
  /** "feature" is the large testimonial; "compact" is the review list item. */
  variant?: "feature" | "compact";
  eyebrow?: string;
  footerAction?: ReactNode;
  className?: string;
}
export function ReviewCard({ review, variant = "compact", eyebrow, footerAction, className }: ReviewCardProps) {
  if (variant === "feature") {
    return (
      <Card padding="xl" className={cn("flex flex-col justify-between", className)}>
        <div>
          <div className="mb-gutter-md flex items-center justify-between">
            {eyebrow && <span className="text-label-md uppercase tracking-wider text-secondary">{eyebrow}</span>}
            <Rating value={review.rating} variant="full" />
          </div>
          {review.image && (
            <div className="relative mb-gutter-md aspect-square overflow-hidden rounded-sm bg-surface-container-low">
              <Image src={review.image} alt="Customer photo" fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
            </div>
          )}
          <blockquote className="text-pretty text-body-md text-on-surface">“{review.body}”</blockquote>
        </div>
        <div className="mt-gutter-md flex items-center justify-between border-t border-outline-variant pt-gutter-md">
          <div>
            <p className="text-label-lg text-on-surface">{review.author}</p>
            {(review.verified || review.location) && (
              <p className="text-body-sm text-on-surface-variant">
                {[review.verified && "Verified buyer", review.location].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          {footerAction}
        </div>
      </Card>
    );
  }
  return (
    <Card as="article" padding="lg" className={cn("flex gap-gutter-md", className)}>
      {review.image && (
        <div className="relative size-20 shrink-0 overflow-hidden rounded-sm">
          <Image src={review.image} alt="Customer photo" fill sizes="80px" className="object-cover" />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-gutter-xs">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="text-label-md text-on-surface">{review.author}</span>
          {review.variant && <span className="font-mono text-mono-sm text-on-surface-variant">{review.variant}</span>}
        </div>
        <div className="flex items-center gap-gutter-sm">
          <Rating value={review.rating} variant="full" className="text-body-sm" />
          {review.verified && <span className="text-label-sm text-success">Verified buyer</span>}
        </div>
        <p className="text-body-sm text-on-surface-variant">“{review.body}”</p>
        {review.reply && (
          <div className="mt-gutter-xs rounded-sm bg-surface-container-low px-3 py-2 text-body-sm">
            <span className="text-label-md">Reply from SamChael: </span>
            {review.reply}
          </div>
        )}
      </div>
    </Card>
  );
}
