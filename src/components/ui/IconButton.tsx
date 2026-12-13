import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode;
  /** Required for accessibility: icon-only buttons need a name. */
  label: string;
  variant?: "outline" | "ghost" | "solid";
  shape?: "square" | "round";
  size?: "sm" | "md";
  /** Small count bubble, e.g. wishlist items. */
  badge?: number;
  href?: string;
}

export function IconButton({
  icon,
  label,
  variant = "outline",
  shape = "square",
  size = "md",
  badge,
  href,
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  const classes = cn(
    "relative inline-flex shrink-0 items-center justify-center text-[20px] transition-colors cursor-pointer",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
    size === "md" ? "size-10" : "size-8",
    shape === "round" ? "rounded-full" : "rounded-sm",
    variant === "outline" && "border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container",
    variant === "ghost" && "text-on-surface hover:bg-surface-container",
    variant === "solid" && "bg-primary text-on-primary hover:bg-primary-container",
    className,
  );
  const inner = (
    <>
      <span aria-hidden className="flex">
        {icon}
      </span>
      {!!badge && (
        <span className="absolute -right-1.5 -top-1.5 min-w-4 rounded-full bg-secondary px-1 text-center font-mono text-[10px] leading-4 text-on-secondary tabular-nums">
          {badge}
        </span>
      )}
    </>
  );

  if (href) {
    return (
      <Link href={href} aria-label={label} className={classes}>
        {inner}
      </Link>
    );
  }
  return (
    <button type={type} aria-label={label} className={classes} {...rest}>
      {inner}
    </button>
  );
}
