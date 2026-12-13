"use client";

import { Button, Card, Chip, Skeleton } from "@/components/ui";
import { Checkbox, Select } from "@/components/forms";
import { cn } from "@/lib/utils";
import type { ActiveFilters, FilterGroup, SortKey } from "@/types";

/* ---------- VerticalTabs ---------- */
export interface TabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
}
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  label,
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cn("flex flex-wrap items-center gap-gutter-sm", className)}>
      {items.map((t) => (
        <Chip key={t.value} role="tab" selected={t.value === value} onClick={() => onChange(t.value)}>
          {t.label}
          {t.count !== undefined && ` (${t.count})`}
        </Chip>
      ))}
    </div>
  );
}

/* ---------- FilterSidebar ---------- */
export interface FilterSidebarProps {
  groups?: FilterGroup[];
  loading?: boolean;
  value: ActiveFilters;
  onChange: (next: ActiveFilters) => void;
  title?: string;
  className?: string;
}

export function FilterSidebar({ groups, loading, value, onChange, title = "Filter Attributes", className }: FilterSidebarProps) {
  const toggle = (groupId: string, optionValue: string) => {
    const current = value[groupId] ?? [];
    const next = current.includes(optionValue) ? current.filter((v) => v !== optionValue) : [...current, optionValue];
    onChange({ ...value, [groupId]: next });
  };
  const setSingle = (groupId: string, optionValue: string) =>
    onChange({ ...value, [groupId]: optionValue ? [optionValue] : [] });

  return (
    <Card as="aside" padding="lg" className={cn("flex flex-col gap-gutter-lg", className)}>
      <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
        <h2 className="text-title-md">{title}</h2>
        <Button variant="link" className="no-underline hover:underline text-secondary" onClick={() => onChange({})}>
          Clear All
        </Button>
      </div>

      {loading &&
        Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}

      {groups?.map((g) => {
        const selected = value[g.id] ?? [];
        return (
          <fieldset key={g.id}>
            <legend className="mb-gutter-sm text-label-md">{g.label}</legend>
            {g.type === "checkbox" && (
              <div className="flex flex-col gap-gutter-xs">
                {g.options.map((o) => (
                  <Checkbox
                    key={o.value}
                    label={o.count !== undefined ? `${o.label} (${o.count})` : o.label}
                    checked={selected.includes(o.value)}
                    onChange={() => toggle(g.id, o.value)}
                  />
                ))}
              </div>
            )}
            {g.type === "pill" && (
              <div className="flex flex-wrap gap-gutter-xs">
                {g.options.map((o) => (
                  <Chip key={o.value} size="sm" selected={selected.includes(o.value)} onClick={() => toggle(g.id, o.value)}>
                    {o.label}
                  </Chip>
                ))}
              </div>
            )}
            {g.type === "select" && (
              <Select
                aria-label={g.label}
                tone="low"
                compact
                value={selected[0] ?? ""}
                placeholder={`Any ${g.label.toLowerCase()}`}
                options={g.options}
                onChange={(e) => setSingle(g.id, e.target.value)}
              />
            )}
          </fieldset>
        );
      })}
    </Card>
  );
}

/* ---------- CatalogToolbar ---------- */
export const sortOptions: { value: SortKey; label: string }[] = [
  { value: "popularity", label: "Popularity" },
  { value: "newest", label: "Newest Drops" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
];

export interface CatalogToolbarProps {
  shown: number;
  total: number;
  activeChips: { groupId: string; value: string; label: string }[];
  onRemove: (groupId: string, value: string) => void;
  sort: SortKey;
  onSortChange: (s: SortKey) => void;
  leading?: React.ReactNode;
}

export function CatalogToolbar({ shown, total, activeChips, onRemove, sort, onSortChange, leading }: CatalogToolbarProps) {
  return (
    <Card tone="low" className="flex flex-col gap-gutter-md px-gutter-md py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-gutter-sm">
        {leading}
        <span className="text-body-sm tabular-nums text-on-surface-variant">
          Showing {shown} of {total}
        </span>
        {activeChips.map((c) => (
          <Chip key={`${c.groupId}-${c.value}`} size="sm" onRemove={() => onRemove(c.groupId, c.value)}>
            {c.label}
          </Chip>
        ))}
      </div>
      <div className="flex items-center gap-gutter-sm">
        <label htmlFor="sort-select" className="text-label-md text-on-surface-variant">
          Sort:
        </label>
        <Select
          id="sort-select"
          compact
          className="w-auto"
          value={sort}
          options={sortOptions}
          onChange={(e) => onSortChange(e.target.value as SortKey)}
        />
      </div>
    </Card>
  );
}
