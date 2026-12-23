"use client";

/** Reusable building blocks for admin pages. */

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { MdChevronLeft, MdChevronRight, MdClose, MdSearch } from "react-icons/md";
import { Badge, Card, IconButton, Skeleton } from "@/components/ui";
import { Input, Select } from "@/components/forms/primitives";
import { cn, formatPrice } from "@/lib/utils";
import type { BadgeTone, SelectOption } from "@/types";
import type { OrderStatus, ProductStatus, StockStatus } from "@/types/admin";

/* ---------- PageHeader ---------- */
export function AdminPageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-gutter-lg flex flex-col gap-gutter-md md:flex-row md:items-end md:justify-between">
      <div>
        {back && (
          <Link href={back.href} className="mb-gutter-xs inline-flex items-center gap-1 text-label-md text-on-surface-variant hover:text-primary">
            <MdChevronLeft aria-hidden /> {back.label}
          </Link>
        )}
        <h1 className="font-display text-headline-md md:text-headline-lg">{title}</h1>
        {description && <p className="mt-gutter-xs text-body-md text-on-surface-variant">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-gutter-sm">{actions}</div>}
    </div>
  );
}

/* ---------- Panel: titled card section ---------- */
export function Panel({
  title,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-gutter-sm border-b border-outline-variant px-gutter-lg py-gutter-md">
          {title && <h2 className="text-title-md">{title}</h2>}
          {action}
        </div>
      )}
      <div className={cn("p-gutter-lg", bodyClassName)}>{children}</div>
    </Card>
  );
}

/* ---------- StatCard ---------- */
export function StatCard({
  label,
  value,
  hint,
  href,
  tone,
  loading,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  tone?: "warning" | "danger";
  loading?: boolean;
}) {
  const body = (
    <Card padding="lg" className={cn("flex h-full flex-col gap-1", href && "transition-colors hover:border-primary")}>
      <span className="text-label-md text-on-surface-variant">{label}</span>
      {loading ? (
        <Skeleton className="h-8 w-24" />
      ) : (
        <span className={cn("text-[28px] font-semibold leading-9", tone === "danger" ? "text-error" : tone === "warning" ? "text-warning" : "text-on-surface")}>
          {value}
        </span>
      )}
      {hint && <span className="text-body-sm text-on-surface-variant">{hint}</span>}
    </Card>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

/* ---------- Status badges ---------- */
const orderTones: Record<OrderStatus, BadgeTone> = {
  pending: "warning",
  confirmed: "secondary",
  processing: "secondary",
  ready: "secondary",
  shipped: "secondary",
  ready_for_pickup: "secondary",
  delivered: "success",
  picked_up: "success",
  cancelled: "danger",
  returned: "muted",
  refunded: "muted",
};
export function OrderStatusBadge({ status, label }: { status: OrderStatus; label: string }) {
  return <Badge tone={orderTones[status]}>{label}</Badge>;
}

const stockLabels: Record<StockStatus, [string, BadgeTone]> = { ok: ["In stock", "success"], low: ["Low stock", "warning"], out: ["Out of stock", "danger"] };
export function StockBadge({ status, stock }: { status: StockStatus; stock?: number }) {
  const [label, tone] = stockLabels[status];
  return (
    <Badge tone={tone}>
      {label}
      {stock !== undefined && status !== "out" ? ` · ${stock}` : ""}
    </Badge>
  );
}

const productLabels: Record<ProductStatus, [string, BadgeTone]> = { published: ["Published", "success"], draft: ["Draft", "muted"], archived: ["Archived", "neutral"] };
export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  const [label, tone] = productLabels[status];
  return <Badge tone={tone}>{label}</Badge>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <Badge tone={active ? "success" : "muted"}>{active ? "Active" : "Deactivated"}</Badge>;
}

/* ---------- Filters ---------- */
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mb-gutter-md flex flex-wrap items-end gap-gutter-sm", className)}>{children}</div>;
}

export function SearchInput({ value, onChange, placeholder = "Search", className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn("w-full sm:w-72", className)}>
      <Input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        leftIcon={<MdSearch />}
        className="py-2"
      />
    </div>
  );
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="text-label-sm text-on-surface-variant">
        {label}
      </label>
      <Select id={id} compact value={value} onChange={(e) => onChange(e.target.value)} options={options} placeholder={placeholder} />
    </div>
  );
}

const PRESETS = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "12 months", days: 365 },
];
export function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}
export function daysAgo(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - (days - 1));
  return isoDate(d);
}

/** From/to date inputs with quick presets. Empty values mean "no limit". */
export function DateRangeFilter({
  from,
  to,
  onChange,
  presets = true,
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  presets?: boolean;
}) {
  const fromId = useId();
  const toId = useId();
  const today = isoDate(new Date());
  return (
    <div className="flex flex-wrap items-end gap-gutter-sm">
      <div className="flex flex-col gap-1">
        <label htmlFor={fromId} className="text-label-sm text-on-surface-variant">
          From
        </label>
        <Input id={fromId} type="date" value={from} max={to || today} onChange={(e) => onChange({ from: e.target.value, to })} className="py-1.5 text-body-sm" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={toId} className="text-label-sm text-on-surface-variant">
          To
        </label>
        <Input id={toId} type="date" value={to} min={from} max={today} onChange={(e) => onChange({ from, to: e.target.value })} className="py-1.5 text-body-sm" />
      </div>
      {presets && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Quick ranges">
          {PRESETS.map((p) => {
            const active = from === daysAgo(p.days) && to === today;
            return (
              <button
                key={p.days}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ from: daysAgo(p.days), to: today })}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-label-md cursor-pointer",
                  active ? "border-primary bg-primary text-on-primary" : "border-outline-variant bg-surface-container-lowest hover:border-primary",
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- Pagination ---------- */
export function Pagination({ page, pageSize, count, onPage }: { page: number; pageSize: number; count: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (count === 0) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(count, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm text-body-sm text-on-surface-variant">
      <span className="tabular-nums">
        {first}–{last} of {count}
      </span>
      <div className="flex items-center gap-1">
        <IconButton label="Previous page" icon={<MdChevronLeft />} size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} />
        <span className="px-2 tabular-nums">
          {page} / {pages}
        </span>
        <IconButton label="Next page" icon={<MdChevronRight />} size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} />
      </div>
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-gutter-lg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "flex max-h-[92vh] w-full flex-col rounded-t-lg bg-surface-container-lowest shadow-xl sm:rounded-lg",
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex items-center justify-between border-b border-outline-variant px-gutter-lg py-gutter-md">
          <h2 id={titleId} className="text-title-lg">
            {title}
          </h2>
          <IconButton label="Close" icon={<MdClose />} variant="ghost" size="sm" onClick={onClose} />
        </div>
        <div className="overflow-y-auto px-gutter-lg py-gutter-lg">{children}</div>
        {footer && <div className="flex justify-end gap-gutter-sm border-t border-outline-variant px-gutter-lg py-gutter-md">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Small helpers ---------- */
export function Money({ value, className }: { value: number | string | null | undefined; className?: string }) {
  if (value === null || value === undefined || value === "") return <span className={className}>—</span>;
  return <span className={cn("tabular-nums", className)}>{formatPrice(Number(value))}</span>;
}

export function DateTime({ value, dateOnly }: { value: string | null | undefined; dateOnly?: boolean }) {
  if (!value) return <span>—</span>;
  const d = new Date(value);
  return (
    <time dateTime={value} className="tabular-nums">
      {dateOnly ? d.toLocaleDateString() : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
    </time>
  );
}

export function DefinitionList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-gutter-lg gap-y-gutter-sm sm:grid-cols-[max-content_1fr]">
      {items.map((i) => (
        <div key={i.label} className="contents">
          <dt className="text-label-md text-on-surface-variant">{i.label}</dt>
          <dd className="text-body-md text-on-surface">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function NoAccess({ what = "this section" }: { what?: string }) {
  return (
    <Card padding="xl" className="text-center">
      <p className="font-display text-headline-sm">You don&apos;t have access to {what}</p>
      <p className="mt-gutter-xs text-body-md text-on-surface-variant">Ask a super admin to change your role if you need it.</p>
    </Card>
  );
}

/* ---------- AdminTabs: section tabs kept in ?tab= so links and refreshes land on the same tab ---------- */
export function useTab<T extends string>(tabs: readonly T[], fallback: T): [T, (t: T) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const current = params.get("tab") as T | null;
  const tab = current && tabs.includes(current) ? current : fallback;
  const setTab = (t: T) => {
    const next = new URLSearchParams(params.toString());
    next.set("tab", t);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  return [tab, setTab];
}

export function AdminTabs<T extends string>({ tabs, value, onChange, label }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-gutter-lg flex gap-1 overflow-x-auto border-b border-outline-variant">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={t.value === value}
          onClick={() => onChange(t.value)}
          className={cn(
            "-mb-px flex shrink-0 items-center gap-gutter-xs border-b-2 px-gutter-md py-gutter-sm text-label-lg transition-colors",
            t.value === value ? "border-primary text-on-surface" : "border-transparent text-on-surface-variant hover:text-on-surface",
          )}
        >
          {t.label}
          {!!t.count && <span className="rounded-full bg-secondary px-1.5 text-[11px] leading-4 text-on-secondary">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
