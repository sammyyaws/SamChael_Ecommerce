"use client";

/**
 * Plain, controlled form primitives. Use them directly (e.g. in filters) or through
 * the Formik-bound fields in ./fields.tsx.
 */
import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { MdVisibility, MdVisibilityOff } from "react-icons/md";
import { cn } from "@/lib/utils";
import type { SelectOption } from "@/types";

const controlBase =
  "w-full rounded-sm border bg-surface-container-lowest text-body-md text-on-surface placeholder:text-on-surface-variant " +
  "focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60";

/* ---------- FieldWrapper: label, hint, error ---------- */
export interface FieldWrapperProps {
  id: string;
  label?: ReactNode;
  labelAction?: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}
export function FieldWrapper({ id, label, labelAction, hint, error, className, children }: FieldWrapperProps) {
  return (
    <div className={cn("flex flex-col gap-gutter-xs", className)}>
      {(label || labelAction) && (
        <div className="flex items-center justify-between gap-gutter-sm">
          {label && (
            <label htmlFor={id} className="text-label-md text-on-surface">
              {label}
            </label>
          )}
          {labelAction}
        </div>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-body-sm text-error">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-body-sm text-on-surface-variant">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

/* ---------- Input ---------- */
export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
  invalid?: boolean;
  mono?: boolean;
  tone?: "lowest" | "low";
}
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { leftIcon, rightSlot, invalid, mono, tone = "lowest", className, type = "text", ...rest },
  ref,
) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <div className="relative flex items-center">
      {leftIcon && (
        <span aria-hidden className="pointer-events-none absolute left-3 flex text-title-md text-on-surface-variant">
          {leftIcon}
        </span>
      )}
      <input
        ref={ref}
        type={isPassword && show ? "text" : type}
        aria-invalid={invalid || undefined}
        className={cn(
          controlBase,
          "px-3.5 py-2.5",
          leftIcon && "pl-10",
          (isPassword || rightSlot) && "pr-10",
          invalid ? "border-error" : "border-outline-variant",
          tone === "low" && "bg-surface-container-low",
          mono && "font-mono text-mono-md",
          className,
        )}
        {...rest}
      />
      {isPassword ? (
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-3 flex text-title-md text-on-surface-variant hover:text-on-surface cursor-pointer"
        >
          {show ? <MdVisibilityOff aria-hidden /> : <MdVisibility aria-hidden />}
        </button>
      ) : (
        rightSlot && <span className="absolute right-3 flex">{rightSlot}</span>
      )}
    </div>
  );
});

/* ---------- Select ---------- */
export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: SelectOption[];
  placeholder?: string;
  invalid?: boolean;
  tone?: "lowest" | "low";
  size?: never;
  compact?: boolean;
}
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { options, placeholder, invalid, tone = "lowest", compact, className, ...rest },
  ref,
) {
  return (
    <select
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        controlBase,
        compact ? "px-3 py-1.5 text-body-sm" : "px-3 py-2.5",
        invalid ? "border-error" : "border-outline-variant",
        tone === "low" && "bg-surface-container-low",
        className,
      )}
      {...rest}
    >
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
});

/* ---------- Checkbox ---------- */
export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
  size?: never;
  textSize?: "sm" | "md";
}
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, textSize = "md", className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <label
      htmlFor={inputId}
      className={cn(
        "flex items-start gap-gutter-sm cursor-pointer",
        textSize === "md" ? "text-body-md text-on-surface" : "text-body-sm text-on-surface-variant",
        className,
      )}
    >
      <input ref={ref} id={inputId} type="checkbox" className="mt-1 size-4 shrink-0 rounded-sm border-outline" {...rest} />
      <span>{label}</span>
    </label>
  );
});

/* ---------- Textarea ---------- */
export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ invalid, className, rows = 4, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(
        "w-full rounded-sm border bg-surface-container-lowest px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-1",
        invalid ? "border-error focus:border-error focus:ring-error" : "border-outline-variant focus:border-primary focus:ring-primary",
        className,
      )}
      {...rest}
    />
  );
});
