"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { MdArrowDownward, MdArrowUpward } from "react-icons/md";
import { Card, Skeleton } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Value sent as ?ordering= when the header is clicked (descending adds "-"). */
  sortKey?: string;
  align?: "left" | "right" | "center";
  className?: string;
  /** Hide on small screens. */
  hideOnMobile?: boolean;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  getRowId: (row: T) => string | number;
  loading?: boolean;
  empty?: ReactNode;
  /** Current ordering, e.g. "-price". */
  ordering?: string;
  onOrderingChange?: (ordering: string) => void;
  selectable?: boolean;
  selected?: Set<string | number>;
  onSelectedChange?: (selected: Set<string | number>) => void;
  /** Makes the first column a link to the row's page. */
  rowHref?: (row: T) => string;
  footer?: ReactNode;
  caption?: string;
}

/** Table used across the admin: sortable headers, row selection, loading and empty states. */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  loading,
  empty,
  ordering,
  onOrderingChange,
  selectable,
  selected = new Set(),
  onSelectedChange,
  rowHref,
  footer,
  caption,
}: DataTableProps<T>) {
  const ids = rows?.map(getRowId) ?? [];
  const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));
  const toggleAll = () => onSelectedChange?.(allSelected ? new Set() : new Set(ids));
  const toggle = (id: string | number) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedChange?.(next);
  };
  const alignClass = (a?: Column<T>["align"]) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-body-md md:min-w-[640px]">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-surface-container-low">
            <tr>
              {selectable && (
                <th scope="col" className="w-10 px-gutter-md py-3">
                  <input type="checkbox" aria-label="Select all rows" checked={allSelected} onChange={toggleAll} className="size-4" />
                </th>
              )}
              {columns.map((c) => {
                const active = ordering?.replace(/^-/, "") === c.sortKey;
                const desc = ordering?.startsWith("-");
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (desc ? "descending" : "ascending") : undefined}
                    className={cn("whitespace-nowrap px-gutter-md py-3 text-label-md text-on-surface-variant", alignClass(c.align), c.hideOnMobile && "hidden md:table-cell", c.className)}
                  >
                    {c.sortKey && onOrderingChange ? (
                      <button
                        type="button"
                        onClick={() => onOrderingChange(active && !desc ? `-${c.sortKey}` : c.sortKey!)}
                        className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                      >
                        {c.header}
                        {active && (desc ? <MdArrowDownward aria-hidden /> : <MdArrowUpward aria-hidden />)}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading && !rows?.length
              ? Array.from({ length: 6 }, (_, i) => (
                  <tr key={i} className="border-t border-outline-variant">
                    {selectable && <td className="px-gutter-md py-3" />}
                    {columns.map((c) => (
                      <td key={c.key} className={cn("px-gutter-md py-3", c.hideOnMobile && "hidden md:table-cell")}>
                        <Skeleton className="h-4 w-full max-w-40" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows?.map((row) => {
                  const id = getRowId(row);
                  return (
                    <tr key={id} className={cn("border-t border-outline-variant transition-colors hover:bg-surface-container-low", selected.has(id) && "bg-surface-container-low")}>
                      {selectable && (
                        <td className="px-gutter-md py-3">
                          <input type="checkbox" aria-label={`Select row ${id}`} checked={selected.has(id)} onChange={() => toggle(id)} className="size-4" />
                        </td>
                      )}
                      {columns.map((c, i) => (
                        <td key={c.key} className={cn("px-gutter-md py-3 align-middle", alignClass(c.align), c.hideOnMobile && "hidden md:table-cell", c.className)}>
                          {i === 0 && rowHref ? (
                            <Link href={rowHref(row)} className="font-semibold text-on-surface hover:text-secondary hover:underline">
                              {c.cell(row)}
                            </Link>
                          ) : (
                            c.cell(row)
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
      {!loading && rows && rows.length === 0 && (
        <div className="border-t border-outline-variant px-gutter-lg py-gutter-xl text-center text-body-md text-on-surface-variant">{empty ?? "Nothing to show."}</div>
      )}
      {footer && <div className="border-t border-outline-variant">{footer}</div>}
    </Card>
  );
}
