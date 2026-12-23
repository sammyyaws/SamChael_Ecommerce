"use client";

/**
 * Formik-bound fields. Drop them inside <AppForm> (or any <Formik>) and pass `name`;
 * value, change, blur, touched and error handling are wired automatically.
 */
import { Form, Formik, useField, useFormikContext, type FormikConfig, type FormikHelpers, type FormikValues } from "formik";
import { useId, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { SelectOption } from "@/types";
import { Checkbox, FieldWrapper, Input, Select, Textarea, type InputProps } from "./primitives";

/* ---------- AppForm ---------- */
export interface AppFormProps<T extends FormikValues> extends Omit<FormikConfig<T>, "children" | "onSubmit"> {
  onSubmit: (values: T, helpers: FormikHelpers<T>) => void | Promise<unknown>;
  className?: string;
  children: ReactNode;
}
export function AppForm<T extends FormikValues>({ className, children, ...config }: AppFormProps<T>) {
  return (
    <Formik<T> {...config}>
      <Form noValidate className={cn("flex flex-col gap-gutter-md", className)}>
        {children}
      </Form>
    </Formik>
  );
}

/* ---------- TextField ---------- */
export interface TextFieldProps extends Omit<InputProps, "name" | "invalid"> {
  name: string;
  label?: ReactNode;
  labelAction?: ReactNode;
  hint?: ReactNode;
  wrapperClassName?: string;
}
export function TextField({ name, label, labelAction, hint, wrapperClassName, id, ...rest }: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [field, meta] = useField(name);
  const error = meta.touched ? meta.error : undefined;
  return (
    <FieldWrapper id={inputId} label={label} labelAction={labelAction} hint={hint} error={error} className={wrapperClassName}>
      <Input
        id={inputId}
        {...field}
        value={field.value ?? ""}
        invalid={!!error}
        aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
        {...rest}
      />
    </FieldWrapper>
  );
}

/* ---------- TextAreaField ---------- */
export interface TextAreaFieldProps {
  name: string;
  label?: ReactNode;
  hint?: ReactNode;
  rows?: number;
  placeholder?: string;
  className?: string;
}
export function TextAreaField({ name, label, hint, rows, placeholder, className }: TextAreaFieldProps) {
  const id = useId();
  const [field, meta] = useField(name);
  const error = meta.touched ? meta.error : undefined;
  return (
    <FieldWrapper id={id} label={label} hint={hint} error={error} className={className}>
      <Textarea id={id} {...field} value={field.value ?? ""} rows={rows} placeholder={placeholder} invalid={!!error} />
    </FieldWrapper>
  );
}

/* ---------- SelectField ---------- */
export interface SelectFieldProps {
  name: string;
  label?: ReactNode;
  options: SelectOption[];
  placeholder?: string;
  hint?: ReactNode;
  className?: string;
}
export function SelectField({ name, label, options, placeholder, hint, className }: SelectFieldProps) {
  const id = useId();
  const [field, meta] = useField(name);
  const error = meta.touched ? meta.error : undefined;
  return (
    <FieldWrapper id={id} label={label} hint={hint} error={error} className={className}>
      <Select id={id} {...field} options={options} placeholder={placeholder} invalid={!!error} />
    </FieldWrapper>
  );
}

/* ---------- CheckboxField ---------- */
export interface CheckboxFieldProps {
  name: string;
  /** For a group of checkboxes sharing one array field. */
  value?: string;
  label: ReactNode;
  textSize?: "sm" | "md";
  className?: string;
}
export function CheckboxField({ name, value, label, textSize = "sm", className }: CheckboxFieldProps) {
  const [field, meta] = useField({ name, type: "checkbox", value });
  return (
    <div className={className}>
      <Checkbox {...field} label={label} textSize={textSize} />
      {meta.touched && meta.error && <p className="mt-1 text-body-sm text-error">{meta.error}</p>}
    </div>
  );
}

/* ---------- RadioCardGroup ---------- */
export interface RadioCardOption {
  value: string;
  label: string;
  icon?: ReactNode;
  description?: string;
  /** Extra text on the right, e.g. a price. */
  aside?: ReactNode;
}
export interface RadioCardGroupProps {
  name: string;
  label?: string;
  options: RadioCardOption[];
  columns?: 1 | 2 | 3 | 4;
  className?: string;
}
const radioCols = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" };
export function RadioCardGroup({ name, label, options, columns = 3, className }: RadioCardGroupProps) {
  const [field, meta, helpers] = useField<string>(name);
  return (
    <fieldset className={className}>
      {label && <legend className="mb-gutter-xs text-label-md text-on-surface">{label}</legend>}
      <div role="radiogroup" aria-label={label} className={cn("grid grid-cols-1 gap-gutter-sm", radioCols[columns])}>
        {options.map((o) => {
          const selected = field.value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => helpers.setValue(o.value)}
              className={cn(
                "flex items-center gap-gutter-xs rounded-sm border px-3 py-3 text-label-md transition-colors cursor-pointer",
                o.description || o.aside ? "justify-between text-left" : "justify-center",
                selected
                  ? "border-primary bg-surface-container-low text-primary"
                  : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary",
              )}
            >
              <span className="flex items-center gap-gutter-xs">
                {o.icon && <span aria-hidden className="flex text-title-md">{o.icon}</span>}
                <span className="flex flex-col">
                  <span>{o.label}</span>
                  {o.description && <span className="text-body-sm font-normal text-on-surface-variant">{o.description}</span>}
                </span>
              </span>
              {o.aside && <span className="shrink-0 font-mono text-mono-md text-on-surface">{o.aside}</span>}
            </button>
          );
        })}
      </div>
      {meta.touched && meta.error && <p className="mt-1 text-body-sm text-error">{meta.error}</p>}
    </fieldset>
  );
}

/* ---------- SubmitButton ---------- */
export function SubmitButton({ children, ...rest }: Omit<ButtonProps, "type">) {
  const { isSubmitting } = useFormikContext();
  return (
    <Button type="submit" loading={isSubmitting} {...rest}>
      {children}
    </Button>
  );
}

/* ---------- FormStatus: top-level error/success after submit ---------- */
export function FormStatus() {
  const { status } = useFormikContext();
  const s = status as { error?: string; success?: string } | undefined;
  if (!s?.error && !s?.success) return null;
  return (
    <p
      role={s.error ? "alert" : "status"}
      className={cn(
        "rounded-sm px-3 py-2 text-body-sm",
        s.error ? "bg-error-container text-on-error-container" : "bg-surface-container-low text-success",
      )}
    >
      {s.error ?? s.success}
    </p>
  );
}
