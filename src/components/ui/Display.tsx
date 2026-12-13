import Link from "next/link";
import type { HTMLAttributes, ReactNode } from "react";
import { MdStar } from "react-icons/md";
import { cn, formatPrice } from "@/lib/utils";
import type { BadgeTone } from "@/types";

/* ---------- Container ---------- */
export function Container({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mx-auto w-full max-w-[1360px] px-gutter-md md:px-gutter-xl", className)} {...rest} />;
}

/* ---------- Card ---------- */
export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  as?: "div" | "article" | "section" | "aside";
  padding?: "none" | "md" | "lg" | "xl";
  tone?: "lowest" | "low";
}
const cardPadding = { none: "", md: "p-gutter-md", lg: "p-gutter-lg", xl: "p-gutter-lg md:p-gutter-xl" };
export function Card({ as: Tag = "div", padding = "none", tone = "lowest", className, ...rest }: CardProps) {
  return (
    <Tag
      className={cn(
        "rounded-sm border border-outline-variant",
        tone === "lowest" ? "bg-surface-container-lowest" : "bg-surface-container-low",
        cardPadding[padding],
        className,
      )}
      {...rest}
    />
  );
}

/* ---------- Badge ---------- */
const badgeTones: Record<BadgeTone, string> = {
  neutral: "border border-outline-variant bg-surface-container-lowest text-on-surface",
  secondary: "bg-secondary text-on-secondary",
  success: "bg-success text-on-success",
  warning: "bg-[#fdf0d5] text-warning",
  danger: "bg-error-container text-on-error-container",
  muted: "bg-surface-container text-on-surface-variant",
};
export function Badge({ tone = "neutral", children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-block rounded-sm px-2.5 py-1 font-body text-label-sm", badgeTones[tone], className)}>
      {children}
    </span>
  );
}

/* ---------- Price ---------- */
export interface PriceProps {
  amount: number;
  compareAt?: number;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  suffix?: ReactNode;
}
const priceSizes = { sm: "text-mono-sm", md: "text-mono-md", lg: "text-title-lg", xl: "text-headline-md" };
export function Price({ amount, compareAt, size = "md", className, suffix }: PriceProps) {
  return (
    <p className={cn("flex items-baseline gap-gutter-sm font-mono tabular-nums text-on-surface", priceSizes[size], className)}>
      <span>{formatPrice(amount)}</span>
      {compareAt && compareAt > amount && (
        <span className="text-body-sm text-on-surface-variant line-through">{formatPrice(compareAt)}</span>
      )}
      {suffix}
    </p>
  );
}

/* ---------- Rating ---------- */
export interface RatingProps {
  value: number;
  count?: number;
  /** "full" draws five stars, "compact" one star with the number. */
  variant?: "full" | "compact";
  className?: string;
}
export function Rating({ value, count, variant = "compact", className }: RatingProps) {
  const label = `${value} out of 5 stars`;
  if (variant === "full") {
    return (
      <div className={cn("flex items-center gap-0.5 text-accent", className)} role="img" aria-label={label}>
        {Array.from({ length: 5 }, (_, i) => (
          <MdStar key={i} className={cn("text-title-md", i >= Math.round(value) && "opacity-30")} aria-hidden />
        ))}
      </div>
    );
  }
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <MdStar className="text-title-md text-accent" aria-hidden />
      <span className="text-label-md tabular-nums text-on-surface">
        <span className="sr-only">{label}</span>
        <span aria-hidden>{value.toFixed(1)}</span>
        {count !== undefined && ` (${count} Verified Reviews)`}
      </span>
    </div>
  );
}

/* ---------- Eyebrow ---------- */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("font-mono text-mono-md uppercase tracking-widest text-secondary", className)}>{children}</span>
  );
}

/* ---------- SectionHeader ---------- */
export interface SectionHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: ReactNode;
  action?: ReactNode;
  as?: "h1" | "h2";
  size?: "md" | "lg";
  className?: string;
}
export function SectionHeader({ title, description, eyebrow, action, as: H = "h2", size = "lg", className }: SectionHeaderProps) {
  return (
    <div className={cn("mb-gutter-lg flex flex-col gap-gutter-md md:mb-gutter-xl md:flex-row md:items-end md:justify-between", className)}>
      <div>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <H
          className={cn(
            "font-display text-on-surface",
            size === "lg" ? "text-headline-md md:text-headline-lg" : "text-headline-sm md:text-headline-md",
            eyebrow && "mt-gutter-xs",
          )}
        >
          {title}
        </H>
        {description && <p className="mt-gutter-xs max-w-prose text-body-md text-on-surface-variant">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-gutter-sm">{action}</div>}
    </div>
  );
}

/* ---------- Breadcrumb ---------- */
export interface Crumb {
  label: string;
  href?: string;
}
export function Breadcrumb({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={cn("font-mono text-mono-sm uppercase tracking-wider text-on-surface-variant", className)}>
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((c, i) => (
          <li key={`${c.label}-${i}`} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden>/</span>}
            {c.href ? (
              <Link href={c.href} className="hover:text-primary">
                {c.label}
              </Link>
            ) : (
              <span aria-current="page">{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* ---------- Divider ---------- */
export function Divider({ label, className }: { label?: string; className?: string }) {
  if (!label) return <hr className={cn("border-outline-variant", className)} />;
  return (
    <div className={cn("flex items-center py-gutter-xs", className)}>
      <div className="flex-1 border-t border-outline-variant" />
      <span className="px-gutter-sm text-label-sm uppercase text-on-surface-variant">{label}</span>
      <div className="flex-1 border-t border-outline-variant" />
    </div>
  );
}

/* ---------- Stat ---------- */
export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-mono text-mono-md tabular-nums text-on-surface">{value}</p>
      <p className="text-body-sm text-on-surface-variant">{label}</p>
    </div>
  );
}

/* ---------- Skeleton ---------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-sm bg-surface-container", className)} aria-hidden />;
}

/* ---------- EmptyState ---------- */
export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <Card padding="xl" className="flex flex-col items-center gap-gutter-sm text-center">
      <p className="font-display text-headline-sm">{title}</p>
      {description && <p className="max-w-prose text-body-md text-on-surface-variant">{description}</p>}
      {action}
    </Card>
  );
}

/* ---------- PageSkeleton: route-level loading placeholder ---------- */
export function PageSkeleton({ variant = "grid" }: { variant?: "grid" | "detail" }) {
  return (
    <Container className="py-section" aria-busy>
      <Skeleton className="mb-gutter-sm h-3 w-48" />
      <Skeleton className="mb-gutter-xl h-10 w-2/3 max-w-xl" />
      {variant === "grid" ? (
        <div className="grid grid-cols-2 gap-gutter-sm sm:grid-cols-3 sm:gap-gutter-lg lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="aspect-[3/4]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-gutter-xl lg:grid-cols-12">
          <Skeleton className="aspect-[4/5] lg:col-span-7" />
          <div className="flex flex-col gap-gutter-md lg:col-span-5">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
      )}
    </Container>
  );
}
