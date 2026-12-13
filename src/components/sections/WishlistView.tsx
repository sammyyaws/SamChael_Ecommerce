"use client";

import { Button, Container, EmptyState, SectionHeader } from "@/components/ui";
import { ProductGrid } from "@/components/product";
import { useProductsByIds } from "@/hooks/useCatalog";
import { useAppSelector } from "@/store/hooks";

export function WishlistView() {
  const ids = useAppSelector((s) => s.wishlist.productIds);
  const { data, isLoading } = useProductsByIds(ids);

  return (
    <Container className="py-section">
      <SectionHeader
        as="h1"
        title="Your Wishlist"
        description={ids.length ? `${ids.length} saved ${ids.length === 1 ? "piece" : "pieces"}` : undefined}
        className="mb-gutter-xl"
      />
      <ProductGrid
        products={data}
        loading={isLoading && ids.length > 0}
        skeletonCount={Math.min(ids.length, 4)}
        empty={
          <EmptyState
            title="Nothing saved yet"
            description="Tap the heart on any piece to keep it here."
            action={<Button href="/collections/wigs">Start Browsing</Button>}
          />
        }
      />
    </Container>
  );
}
