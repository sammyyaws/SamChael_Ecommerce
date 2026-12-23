"use client";

/**
 * A reusable "list + add/edit form + delete" manager for simple admin records
 * (riders, delivery zones, campaigns, announcements, FAQs…). Describe the fields once;
 * it renders the table, the Formik form in a modal, and wires the API calls.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik, useFormikContext } from "formik";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { MdAdd, MdDeleteOutline, MdEdit } from "react-icons/md";
import * as Yup from "yup";
import { CheckboxField, FormStatus, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/forms";
import { Button, IconButton } from "@/components/ui";
import { apiErrorMessage } from "@/lib/api";
import type { SelectOption } from "@/types";
import { DataTable, type Column } from "./DataTable";
import { Modal } from "./ui";

export type FieldType = "text" | "number" | "money" | "textarea" | "select" | "checkbox" | "datetime" | "multiselect" | "email" | "url" | "image";

export interface FieldDef {
  name: string;
  label: string;
  type?: FieldType;
  hint?: string;
  placeholder?: string;
  options?: SelectOption[];
  required?: boolean;
  /** Half-width on larger screens. */
  half?: boolean;
  /** Only show when this returns true for the current values. */
  showIf?: (values: Record<string, unknown>) => boolean;
  defaultValue?: unknown;
  /** Rows for a textarea. */
  rows?: number;
  /** Turn the stored value into the form's text, and back (e.g. a list as one item per line). */
  format?: (value: unknown) => string;
  parse?: (text: string) => unknown;
  /** For "image": the stored image URL to preview. */
  previewKey?: string;
}

/** Key the chosen file travels under in the body passed to `api.create`/`api.update`. */
export const FILE_KEY = "__file";

export interface ResourceApi<T> {
  list: () => Promise<T[]>;
  create: (body: Record<string, unknown>) => Promise<T>;
  update: (id: number, body: Record<string, unknown>) => Promise<T>;
  remove?: (id: number) => Promise<unknown>;
}

export interface ResourceManagerProps<T extends { id: number }> {
  queryKey: unknown[];
  api: ResourceApi<T>;
  columns: Column<T>[];
  fields: FieldDef[];
  /** e.g. "rider" → "Add rider", "Edit rider". */
  noun: string;
  canManage: boolean;
  empty?: ReactNode;
  /** Turn form values into the API body (default: as-is, "" → null for numbers, dates). */
  toBody?: (values: Record<string, unknown>) => Record<string, unknown>;
  /** Extra validation on top of `required`. */
  schema?: Yup.AnyObjectSchema;
  toolbar?: ReactNode;
}

const toLocalInput = (iso: unknown) => (typeof iso === "string" && iso ? iso.slice(0, 16) : "");

function initialValues<T>(fields: FieldDef[], item: T | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = item ? (item as Record<string, unknown>)[f.name] : undefined;
    if (f.format) out[f.name] = f.format(v ?? f.defaultValue);
    else if (f.type === "image") out[f.name] = null;
    else if (f.type === "checkbox") out[f.name] = v ?? f.defaultValue ?? false;
    else if (f.type === "multiselect") out[f.name] = ((v as unknown[]) ?? (f.defaultValue as unknown[]) ?? []).map(String);
    else if (f.type === "datetime") out[f.name] = toLocalInput(v);
    else out[f.name] = v === null || v === undefined ? (f.defaultValue ?? "") : String(v);
  }
  return out;
}

function defaultBody(fields: FieldDef[], values: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.showIf && !f.showIf(values)) continue;
    const v = values[f.name];
    if (f.parse) out[f.name] = f.parse(String(v ?? ""));
    else if (f.type === "image") {
      if (v) out[FILE_KEY] = v;
    } else if (f.type === "number") out[f.name] = v === "" ? null : Number(v);
    else if (f.type === "money") out[f.name] = v === "" ? null : String(v);
    else if (f.type === "datetime") out[f.name] = v ? new Date(String(v)).toISOString() : null;
    else if (f.type === "multiselect") out[f.name] = (v as string[]).map(Number);
    else if (f.type === "select" && v === "") out[f.name] = null;
    else out[f.name] = v;
  }
  return out;
}

function buildSchema(fields: FieldDef[], extra?: Yup.AnyObjectSchema) {
  const shape: Record<string, Yup.AnySchema> = {};
  for (const f of fields) {
    if (f.type === "number" || f.type === "money") {
      const n = Yup.number().typeError("Enter a number").min(0, "Can't be negative");
      shape[f.name] = f.required ? n.required(`${f.label} is required`) : n.transform((v, raw) => (raw === "" ? undefined : v)).optional();
    } else if (f.type === "email") shape[f.name] = Yup.string().email("Enter a valid email");
    else if (f.type === "url") shape[f.name] = Yup.string().url("Enter a full URL starting with https://");
    if (f.required && !shape[f.name]) shape[f.name] = Yup.string().trim().required(`${f.label} is required`);
  }
  const base = Yup.object(shape);
  return extra ? base.concat(extra) : base;
}

/** Renders one field from its definition. Reusable on its own for custom forms. */
export function FieldFromDef({ f, item }: { f: FieldDef; item?: Record<string, unknown> | null }) {
  const wrap = f.half ? "" : "sm:col-span-2";
  switch (f.type) {
    case "image":
      return <ImageField f={f} preview={f.previewKey && item ? (item[f.previewKey] as string | null) : null} className={wrap} />;
    case "textarea":
      return <TextAreaField name={f.name} label={f.label} hint={f.hint} placeholder={f.placeholder} rows={f.rows} className={wrap} />;
    case "select":
      return (
        <div className={wrap}>
          <SelectField name={f.name} label={f.label} hint={f.hint} options={f.options ?? []} placeholder={f.required ? undefined : (f.placeholder ?? "None")} />
        </div>
      );
    case "checkbox":
      return (
        <div className={wrap}>
          <CheckboxField name={f.name} label={f.label} textSize="md" />
        </div>
      );
    case "multiselect":
      return <MultiSelectField f={f} className={wrap} />;
    default:
      return (
        <TextField
          name={f.name}
          label={f.label}
          hint={f.hint}
          placeholder={f.placeholder}
          type={f.type === "money" || f.type === "number" ? "number" : f.type === "datetime" ? "datetime-local" : f.type === "url" ? "url" : f.type === "email" ? "email" : "text"}
          step={f.type === "money" ? "0.01" : undefined}
          min={f.type === "money" || f.type === "number" ? 0 : undefined}
          wrapperClassName={wrap}
        />
      );
  }
}

function ImageField({ f, preview, className }: { f: FieldDef; preview: string | null; className?: string }) {
  const { setFieldValue, values } = useFormikContext<Record<string, unknown>>();
  const file = values[f.name] as File | null;
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const shown = url ?? preview;
  return (
    <div className={className}>
      <label className="mb-gutter-xs block text-label-md" htmlFor={`file-${f.name}`}>
        {f.label}
      </label>
      <div className="flex items-center gap-gutter-md">
        {shown && (
          // eslint-disable-next-line @next/next/no-img-element -- local blob preview
          <img src={shown} alt="" className="size-16 rounded-sm border border-outline-variant object-cover" />
        )}
        <input
          id={`file-${f.name}`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="text-body-sm file:mr-gutter-sm file:rounded-sm file:border file:border-outline-variant file:bg-surface-container-lowest file:px-3 file:py-1.5 file:text-label-md"
          onChange={(e) => setFieldValue(f.name, e.target.files?.[0] ?? null)}
        />
      </div>
      {f.hint && <p className="mt-1 text-body-sm text-on-surface-variant">{f.hint}</p>}
    </div>
  );
}

/** Checkbox list for many-to-many choices (e.g. which categories a code applies to). */
function MultiSelectField({ f, className }: { f: FieldDef; className?: string }) {
  return (
    <fieldset className={className}>
      <legend className="mb-gutter-xs text-label-md">{f.label}</legend>
      {f.hint && <p className="mb-gutter-xs text-body-sm text-on-surface-variant">{f.hint}</p>}
      <div className="grid max-h-48 grid-cols-1 gap-1 overflow-y-auto rounded-sm border border-outline-variant p-gutter-sm sm:grid-cols-2">
        {(f.options ?? []).map((o) => (
          <CheckboxField key={o.value} name={f.name} value={o.value} label={o.label} />
        ))}
      </div>
    </fieldset>
  );
}

export function ResourceForm({
  fields,
  item,
  onSubmit,
  submitLabel,
  schema,
}: {
  fields: FieldDef[];
  item: Record<string, unknown> | null;
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
  submitLabel: string;
  schema?: Yup.AnyObjectSchema;
}) {
  return (
    <Formik
      initialValues={initialValues(fields, item)}
      validationSchema={buildSchema(fields, schema)}
      onSubmit={async (values, { setStatus }) => {
        setStatus(undefined);
        try {
          await onSubmit(values);
        } catch (e) {
          setStatus({ error: apiErrorMessage(e, "Couldn't save.") });
        }
      }}
    >
      {({ values }) => (
        <Form noValidate className="flex flex-col gap-gutter-md">
          <FormStatus />
          <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            {fields
              .filter((f) => !f.showIf || f.showIf(values))
              .map((f) => (
                <FieldFromDef key={f.name} f={f} item={item} />
              ))}
          </div>
          <SubmitButton className="self-start">{submitLabel}</SubmitButton>
        </Form>
      )}
    </Formik>
  );
}

export function ResourceManager<T extends { id: number }>({ queryKey, api, columns, fields, noun, canManage, empty, toBody, schema, toolbar }: ResourceManagerProps<T>) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey, queryFn: api.list });
  const [editing, setEditing] = useState<T | "new" | null>(null);
  const [deleting, setDeleting] = useState<T | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const remove = useMutation({
    mutationFn: (id: number) => api.remove!(id),
    onSuccess: () => {
      setDeleting(null);
      refresh();
    },
  });
  const actions: Column<T> = {
    key: "_actions",
    header: <span className="sr-only">Actions</span>,
    align: "right",
    cell: (row) =>
      canManage && (
        <span className="flex justify-end gap-1">
          <IconButton label={`Edit ${noun}`} icon={<MdEdit />} variant="ghost" size="sm" onClick={() => setEditing(row)} />
          {api.remove && <IconButton label={`Delete ${noun}`} icon={<MdDeleteOutline />} variant="ghost" size="sm" onClick={() => setDeleting(row)} />}
        </span>
      ),
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>{toolbar}</div>
        {canManage && (
          <Button size="sm" leftIcon={<MdAdd aria-hidden />} onClick={() => setEditing("new")}>
            Add {noun}
          </Button>
        )}
      </div>
      <DataTable rows={data} loading={isLoading} getRowId={(r) => r.id} columns={[...columns, actions]} empty={empty ?? `No ${noun}s yet.`} caption={`${noun}s`} />
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? `Add ${noun}` : `Edit ${noun}`} size="lg">
        {editing !== null && (
          <ResourceForm
            fields={fields}
            schema={schema}
            item={editing === "new" ? null : (editing as unknown as Record<string, unknown>)}
            submitLabel={editing === "new" ? `Add ${noun}` : "Save"}
            onSubmit={async (values) => {
              const body = toBody ? toBody(values) : defaultBody(fields, values);
              if (editing === "new") await api.create(body);
              else await api.update(editing.id, body);
              setEditing(null);
              refresh();
            }}
          />
        )}
      </Modal>
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Delete this ${noun}?`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-body-md">This can&apos;t be undone.</p>
        {remove.error && <p className="mt-gutter-sm text-body-sm text-error">{apiErrorMessage(remove.error)}</p>}
      </Modal>
    </div>
  );
}

export { defaultBody };
