import Image from "next/image";
import Link from "next/link";
import { Badge, Button, Card, Price, Skeleton } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { Product } from "@/types";
import { AddToBagButton } from "./actions";

export interface ProductCardProps {
  product: Product;
  /** Hide the Add to Bag button (e.g. in carousels). */
  showAddButton?: boolean;
  imageAspect?: "portrait" | "square";
  priority?: boolean;
  className?: string;
}

export function ProductCard({ product, showAddButton = true, imageAspect = "portrait", priority, className }: ProductCardProps) {
  const href = `/products/${product.slug}`;
  return (
    <Card as="article" className={cn("group flex flex-col justify-between overflow-hidden", className)}>
      <Link href={href} className="block">
        <div
          className={cn(
            "relative overflow-hidden bg-surface-container-low",
            imageAspect === "portrait" ? "aspect-[3/4]" : "aspect-square",
          )}
        >
          <Image
            src={product.images[0]}
            alt={product.name}
            fill
            priority={priority}
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
          {product.badge && (
            <Badge tone={product.badge.tone} className="absolute left-3 top-3">
              {product.badge.label}
            </Badge>
          )}
        </div>
        <div className="flex flex-col gap-gutter-xs p-gutter-md">
          <p className="font-mono text-mono-sm text-on-surface-variant">{product.specs}</p>
          <h3 className="text-title-md text-on-surface">{product.name}</h3>
          <Price amount={product.price} compareAt={product.compareAtPrice} />
        </div>
      </Link>
      {showAddButton && (
        <div className="px-gutter-md pb-gutter-md">
          {/* Products with options go to the detail page to choose them. */}
          {product.options?.length ? (
            <Button href={href} fullWidth>
              Choose Options
            </Button>
          ) : (
            <AddToBagButton product={product} fullWidth />
          )}
        </div>
      )}
    </Card>
  );
}

export function ProductCardSkeleton() {
  return (
    <Card className="overflow-hidden">
      <Skeleton className="aspect-[3/4] rounded-none" />
      <div className="flex flex-col gap-2 p-gutter-md">
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="mt-2 h-9 w-full" />
      </div>
    </Card>
  );
}
