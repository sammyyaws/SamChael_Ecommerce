"use client";

import { MdAdd, MdRemove } from "react-icons/md";
import { cn } from "@/lib/utils";

export interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label?: string;
  className?: string;
}

export function QuantityStepper({ value, onChange, min = 0, max = 99, label = "Quantity", className }: QuantityStepperProps) {
  const btn =
    "inline-flex items-center justify-center px-2.5 py-1.5 hover:bg-surface-container disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed";
  return (
    <div className={cn("inline-flex items-center rounded-sm border border-outline-variant", className)} role="group" aria-label={label}>
      <button type="button" className={btn} aria-label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <MdRemove aria-hidden />
      </button>
      <span className="min-w-8 px-2 text-center font-mono text-mono-sm tabular-nums" aria-live="polite">
        {value}
      </span>
      <button type="button" className={btn} aria-label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <MdAdd aria-hidden />
      </button>
    </div>
  );
}
