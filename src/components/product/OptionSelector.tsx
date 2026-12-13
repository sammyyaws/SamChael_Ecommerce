"use client";

import { useId } from "react";
import { Chip } from "@/components/ui";
import { Select } from "@/components/forms";
import type { ProductOption } from "@/types";

export interface OptionSelectorProps {
  option: ProductOption;
  value: string;
  onChange: (value: string) => void;
}

/** Renders one product option (Length, Lace Type, Ring Size…) as pills or a select. */
export function OptionSelector({ option, value, onChange }: OptionSelectorProps) {
  const id = useId();
  if (option.display === "select") {
    return (
      <div>
        <label htmlFor={id} className="mb-gutter-xs block text-label-md">
          {option.name}
        </label>
        <Select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          options={option.values.map((v) => ({ value: v, label: v }))}
        />
      </div>
    );
  }
  return (
    <div role="radiogroup" aria-labelledby={id}>
      <div className="mb-gutter-xs flex items-center justify-between">
        <span id={id} className="text-label-md">
          {option.name}
        </span>
        <span className="font-mono text-mono-sm text-on-surface-variant">Selected: {value}</span>
      </div>
      <div className="grid grid-cols-5 gap-gutter-xs">
        {option.values.map((v) => (
          <Chip key={v} shape="square" selected={v === value} onClick={() => onChange(v)} className="py-2 font-mono">
            {v}
          </Chip>
        ))}
      </div>
    </div>
  );
}
