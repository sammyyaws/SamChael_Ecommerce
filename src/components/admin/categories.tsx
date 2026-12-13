"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik } from "formik";
import Image from "next/image";
import { useState } from "react";
import { MdAdd, MdDeleteOutline, MdEdit } from "react-icons/md";
import * as Yup from "yup";
import { CheckboxField, FormStatus, SelectField, SubmitButton, TextField } from "@/components/forms";
import { Badge, Button, IconButton } from "@/components/ui";
import { useCan } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { adminApi } from "@/services/admin";
import type { AdminCategory } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { AdminPageHeader, ActiveBadge, Modal } from "./ui";

const VERTICALS = [
  { value: "wigs", label: "Wigs" },
  { value: "jewelry", label: "Jewelry & Watches" },
  { value: "bags", label: "Bags" },
];

function CategoryForm({ category, categories, onDone }: { category: AdminCategory | null; categories: AdminCategory[]; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const parents = categories.filter((c) => !c.parent && c.id !== category?.id).map((c) => ({ value: String(c.id), label: c.name }));
  const hasChildren = !!category && categories.some((c) => c.parent === category.id);
  return (
    <Formik
      initialValues={{
        name: category?.name ?? "",
        slug: category?.slug ?? "",
        tagline: category?.tagline ?? "",
        parent: category?.parent ? String(category.parent) : "",
        vertical: category?.vertical ?? "wigs",
        image_url: category?.image_url ?? "",
        position: String(category?.position ?? 0),
        is_active: category?.is_active ?? true,
      }}
      validationSchema={Yup.object({
        name: Yup.string().trim().required("Name is required"),
        image_url: Yup.string().url("Enter a full URL"),
        position: Yup.number().typeError("Enter a number").integer().min(0),
      })}
      onSubmit={async (v, { setStatus }) => {
        try {
          const body = {
            name: v.name.trim(),
            slug: v.slug.trim(),
            tagline: v.tagline,
            parent: v.parent ? Number(v.parent) : null,
            vertical: v.vertical,
            image_url: v.image_url,
            position: Number(v.position) || 0,
            is_active: v.is_active,
          };
          await adminApi.saveCategory(category?.id ?? null, body, file);
          queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
          onDone();
        } catch (e) {
          setStatus({ error: apiErrorMessage(e, "Couldn't save the category.") });
        }
      }}
    >
      {({ values }) => (
        <Form noValidate className="flex flex-col gap-gutter-md">
          <FormStatus />
          <TextField name="name" label="Name" />
          <SelectField
            name="parent"
            label="Parent category"
            options={parents}
            placeholder={hasChildren ? "None (has subcategories)" : "None (top-level category)"}
            hint="Choose a parent to make this a subcategory."
          />
          {!values.parent && <SelectField name="vertical" label="Store section" options={VERTICALS} />}
          <TextField name="tagline" label="Tagline" placeholder="e.g. HD & Transparent Lace" />
          <div className="flex flex-col gap-1">
            <label className="text-label-md" htmlFor="category-image">
              Image
            </label>
            <input id="category-image" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-body-sm" />
          </div>
          <TextField name="image_url" label="…or image URL" placeholder="https://" />
          <div className="grid grid-cols-2 gap-gutter-md">
            <TextField name="slug" label="URL slug" hint="Leave empty to use the name." />
            <TextField name="position" label="Display order" type="number" min={0} hint="Lower shows first." />
          </div>
          <CheckboxField name="is_active" label="Visible in the store" textSize="md" />
          <SubmitButton>{category ? "Save category" : "Create category"}</SubmitButton>
        </Form>
      )}
    </Formik>
  );
}

export function CategoriesView() {
  const queryClient = useQueryClient();
  const canManage = useCan("categories", "manage");
  const { data, isLoading } = useQuery({ queryKey: ["admin", "categories"], queryFn: () => adminApi.categories() });
  const [editing, setEditing] = useState<AdminCategory | null | "new">(null);
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);
  const del = useMutation({
    mutationFn: (id: number) => adminApi.deleteCategory(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
      setDeleting(null);
    },
  });

  return (
    <RequireAccess module="categories">
      <AdminPageHeader
        title="Categories"
        description="Subcategories appear under their parent, and a parent's collection page includes their products."
        actions={canManage && <Button leftIcon={<MdAdd aria-hidden />} onClick={() => setEditing("new")}>Add category</Button>}
      />
      <DataTable
        caption="Categories"
        rows={data}
        loading={isLoading}
        getRowId={(c) => c.id}
        empty="No categories yet."
        columns={[
          {
            key: "name",
            header: "Category",
            cell: (c) => (
              <span className={c.parent ? "flex items-center gap-gutter-sm pl-gutter-lg" : "flex items-center gap-gutter-sm"}>
                {c.image_src ? (
                  <Image src={c.image_src} alt="" width={36} height={36} className="size-9 rounded-sm object-cover" />
                ) : (
                  <span className="size-9 rounded-sm bg-surface-container" />
                )}
                <span>
                  {c.parent && <span className="text-on-surface-variant">↳ </span>}
                  <span className="font-semibold">{c.name}</span>
                  <span className="block font-mono text-mono-sm text-on-surface-variant">/{c.slug}</span>
                </span>
              </span>
            ),
          },
          { key: "section", header: "Section", cell: (c) => VERTICALS.find((v) => v.value === c.vertical)?.label, hideOnMobile: true },
          { key: "type", header: "Type", cell: (c) => <Badge tone="muted">{c.parent ? `Sub of ${c.parent_name}` : "Top level"}</Badge>, hideOnMobile: true },
          { key: "products", header: "Products", align: "right", cell: (c) => <span className="tabular-nums">{c.product_count}</span> },
          { key: "order", header: "Order", align: "right", cell: (c) => <span className="tabular-nums">{c.position}</span>, hideOnMobile: true },
          { key: "visible", header: "Store", cell: (c) => <ActiveBadge active={c.is_active} /> },
          {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "right",
            cell: (c) =>
              canManage && (
                <span className="flex justify-end gap-1">
                  <IconButton label={`Edit ${c.name}`} icon={<MdEdit />} variant="ghost" size="sm" onClick={() => setEditing(c)} />
                  <IconButton label={`Delete ${c.name}`} icon={<MdDeleteOutline />} variant="ghost" size="sm" onClick={() => setDeleting(c)} />
                </span>
              ),
          },
        ]}
      />
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add category" : "Edit category"}>
        {editing !== null && <CategoryForm category={editing === "new" ? null : editing} categories={data ?? []} onDone={() => setEditing(null)} />}
      </Modal>
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button loading={del.isPending} onClick={() => deleting && del.mutate(deleting.id)}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-body-md">Only empty categories can be deleted. To hide one that has products, edit it and untick “Visible in the store”.</p>
        {del.error && <p className="mt-gutter-sm text-body-sm text-error">{apiErrorMessage(del.error)}</p>}
      </Modal>
    </RequireAccess>
  );
}
