"use client";

import { Button, Card, Eyebrow, Skeleton } from "@/components/ui";
import { formatPrice, roundMoney } from "@/lib/utils";
import { useProductsBySlugs } from "@/hooks/useCatalog";
import { useAppDispatch } from "@/store/hooks";
import { addToCart } from "@/store/slices/cartSlice";
import type { Bundle } from "@/types";
import { MiniProductCard } from "./cards";

export function BundleCard({ bundle, className }: { bundle: Bundle; className?: string }) {
  const dispatch = useAppDispatch();
  const { data: products, isLoading } = useProductsBySlugs(bundle.productSlugs);
  const full = roundMoney((products ?? []).reduce((s, p) => s + p.price, 0));
  const factor = 1 - bundle.discountPercent / 100;
  const bundlePrice = roundMoney(full * factor);

  const addAll = () =>
    products?.forEach((p) =>
      dispatch(
        addToCart({
          product: p,
          price: roundMoney(p.price * factor),
          bundleId: bundle.id,
          // Bundles add each piece with its first option (e.g. the default chain length); shown in the bag.
          options: Object.fromEntries((p.options ?? []).map((o) => [o.name, o.values[0]])),
        }),
      ),
    );

  return (
    <Card padding="xl" className={className ? `flex flex-col justify-between ${className}` : "flex flex-col justify-between"}>
      <div>
        <Eyebrow>{bundle.eyebrow}</Eyebrow>
        <h2 className="mt-gutter-xs font-display text-headline-md md:text-headline-lg">{bundle.title}</h2>
        <p className="mt-gutter-xs max-w-prose text-body-md text-on-surface-variant">{bundle.description}</p>
      </div>

      <div className="my-gutter-lg grid grid-cols-3 gap-gutter-sm md:gap-gutter-md">
        {isLoading || !products
          ? bundle.productSlugs.map((s) => <Skeleton key={s} className="aspect-[4/5]" />)
          : products.map((p) => <MiniProductCard key={p.id} product={p} />)}
      </div>

      <div className="flex flex-col gap-gutter-md border-t border-outline-variant pt-gutter-md sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-body-sm tabular-nums text-on-surface-variant line-through">{formatPrice(full)}</p>
          <p className="font-mono text-title-lg tabular-nums">{formatPrice(bundlePrice)} Bundle Price</p>
        </div>
        <Button size="lg" onClick={addAll} disabled={!products?.length}>
          Add Complete Look to Bag
        </Button>
      </div>
    </Card>
  );
}
