import type { ReactNode } from "react";
import { MdClose } from "react-icons/md";
import { cn } from "@/lib/utils";

export interface ChipProps {
  children: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  /** Turns the chip into a removable "input chip" (e.g. an applied filter). */
  onRemove?: () => void;
  size?: "sm" | "md";
  shape?: "pill" | "square";
  className?: string;
  role?: string;
  ariaSelected?: boolean;
}

export function Chip({
  children,
  selected,
  onClick,
  onRemove,
  size = "md",
  shape = "pill",
  className,
  role,
  ariaSelected,
}: ChipProps) {
  const classes = cn(
    "inline-flex items-center gap-gutter-xs border font-body text-label-md transition-colors",
    shape === "pill" ? "rounded-full" : "rounded-sm justify-center",
    size === "md" ? "px-4 py-1.5" : "px-3 py-1",
    selected
      ? "border-primary bg-primary text-on-primary"
      : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary",
    onRemove && "pr-2",
    className,
  );

  if (onRemove) {
    return (
      <span className={classes}>
        {children}
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${typeof children === "string" ? children : "filter"}`}
          className="inline-flex size-4 items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
        >
          <MdClose aria-hidden />
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      role={role}
      aria-selected={role === "tab" ? ariaSelected ?? selected : undefined}
      aria-pressed={role ? undefined : selected}
      className={cn(classes, "cursor-pointer")}
    >
      {children}
    </button>
  );
}
