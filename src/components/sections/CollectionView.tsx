"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { MdTune } from "react-icons/md";
import { Breadcrumb, Button, Container } from "@/components/ui";
import { CatalogToolbar, FilterSidebar, SegmentedTabs } from "@/components/catalog";
import { ProductGrid } from "@/components/product";
import { categories, verticals } from "@/data/mock";
import { useFilterGroups, useProducts } from "@/hooks/useCatalog";
import { cn } from "@/lib/utils";
import type { ActiveFilters, SortKey, Vertical } from "@/types";

/** Resolve a URL slug to a vertical plus an optional category within it. */
function resolveSlug(slug: string): { vertical: Vertical; category?: string } {
  const v = verticals.find((x) => x.id === slug);
  if (v) return { vertical: v.id };
  const c = categories.find((x) => x.slug === slug);
  if (c) return { vertical: c.vertical, category: c.vertical === c.slug ? undefined : c.slug };
  return { vertical: "wigs" };
}

export function CollectionView({ slug }: { slug: string }) {
  const router = useRouter();
  const { vertical, category } = resolveSlug(slug);
  const meta = verticals.find((v) => v.id === vertical)!;
  const categoryName = categories.find((c) => c.slug === category)?.name;

  const [filters, setFilters] = useState<ActiveFilters>({});
  const [sort, setSort] = useState<SortKey>("popularity");
  const [showFilters, setShowFilters] = useState(false);

  const { data: groups, isLoading: groupsLoading } = useFilterGroups(vertical);
  const { data, isFetching } = useProducts({ vertical, category, filters, sort });

  const activeChips = useMemo(
    () =>
      Object.entries(filters).flatMap(([groupId, values]) =>
        values.map((value) => ({
          groupId,
          value,
          label: groups?.find((g) => g.id === groupId)?.options.find((o) => o.value === value)?.label ?? value,
        })),
      ),
    [filters, groups],
  );

  return (
    <Container className="py-section">
      <div className="mb-gutter-xl flex flex-col gap-gutter-lg border-b border-outline-variant pb-gutter-lg lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Breadcrumb
            items={[
              { label: "Home", href: "/" },
              { label: "Collections", href: "/collections/wigs" },
              { label: meta.label, href: category ? `/collections/${vertical}` : undefined },
              ...(categoryName ? [{ label: categoryName }] : []),
            ]}
          />
          <h1 className="mt-gutter-xs font-display text-display-sm md:text-display-md">{categoryName ?? meta.title}</h1>
          <p className="mt-gutter-xs max-w-prose text-body-md text-on-surface-variant">{meta.description}</p>
        </div>
        <SegmentedTabs
          label="Collection verticals"
          value={vertical}
          items={verticals.map((v) => ({ value: v.id, label: v.label }))}
          onChange={(v) => router.push(`/collections/${v}`)}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-gutter-xl lg:grid-cols-12">
        <FilterSidebar
          groups={groups}
          loading={groupsLoading}
          value={filters}
          onChange={setFilters}
          className={cn("lg:col-span-3", !showFilters && "hidden lg:flex")}
        />
        <div className="flex flex-col gap-gutter-lg lg:col-span-9">
          <CatalogToolbar
            shown={data?.results.length ?? 0}
            total={data?.count ?? 0}
            activeChips={activeChips}
            onRemove={(g, v) => setFilters((f) => ({ ...f, [g]: (f[g] ?? []).filter((x) => x !== v) }))}
            sort={sort}
            onSortChange={setSort}
            leading={
              <Button
                variant="outline"
                size="sm"
                className="lg:hidden"
                leftIcon={<MdTune aria-hidden />}
                aria-expanded={showFilters}
                onClick={() => setShowFilters((s) => !s)}
              >
                Filters
              </Button>
            }
          />
          <ProductGrid products={data?.results} loading={isFetching} columns={3} skeletonCount={6} />
        </div>
      </div>
    </Container>
  );
}
