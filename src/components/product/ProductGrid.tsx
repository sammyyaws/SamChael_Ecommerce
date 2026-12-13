import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { Product } from "@/types";
import { ProductCard, ProductCardSkeleton } from "./ProductCard";

export interface ProductGridProps {
  products?: Product[];
  loading?: boolean;
  /** Columns on large screens. Mobile is always 2, tablet 3 (or 2 when columns is 2). */
  columns?: 2 | 3 | 4;
  skeletonCount?: number;
  empty?: ReactNode;
  className?: string;
}

const lgCols = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" };

export function ProductGrid({ products, loading, columns = 4, skeletonCount, empty, className }: ProductGridProps) {
  const classes = cn(
    "grid grid-cols-2 items-stretch gap-gutter-sm sm:gap-gutter-lg",
    columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3",
    lgCols[columns],
    className,
  );

  if (loading && !products?.length) {
    return (
      <div className={classes}>
        {Array.from({ length: skeletonCount ?? columns }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (!products?.length) {
    return <>{empty ?? <EmptyState title="Nothing here yet" description="Try removing a filter." />}</>;
  }

  return (
    <div className={cn(classes, loading && "opacity-60 transition-opacity")}>
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < 2} />
      ))}
    </div>
  );
}
