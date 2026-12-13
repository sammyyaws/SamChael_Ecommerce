"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FieldArray, Form, Formik, useFormikContext } from "formik";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { MdAdd, MdDeleteOutline, MdStar, MdUploadFile } from "react-icons/md";
import * as Yup from "yup";
import { CheckboxField, FormStatus, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/forms";
import { Select } from "@/components/forms/primitives";
import { Badge, Button, Card, IconButton, Skeleton } from "@/components/ui";
import { useCan, useDebounced } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { adminApi } from "@/services/admin";
import type { SelectOption } from "@/types";
import type { AdminCategory, AdminProductDetail } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { AdminPageHeader, FilterBar, FilterSelect, Modal, Money, Pagination, Panel, ProductStatusBadge, SearchInput, StockBadge } from "./ui";

const PAGE_SIZE = 25;

/** Categories as select options, subcategories shown as "Parent › Child". */
export function useCategoryOptions(): SelectOption[] {
  const { data } = useQuery({ queryKey: ["admin", "categories"], queryFn: () => adminApi.categories() });
  return useMemo(() => (data ?? []).map((c: AdminCategory) => ({ value: String(c.id), label: c.parent_name ? `${c.parent_name} › ${c.name}` : c.name })), [data]);
}

/* ---------- Product list ---------- */
const BULK_ACTIONS: SelectOption[] = [
  { value: "publish", label: "Publish" },
  { value: "unpublish", label: "Unpublish (draft)" },
  { value: "feature", label: "Mark as featured" },
  { value: "unfeature", label: "Remove featured" },
  { value: "bestseller", label: "Mark as bestseller" },
  { value: "unbestseller", label: "Remove bestseller" },
  { value: "set_category", label: "Move to category…" },
  { value: "archive", label: "Archive" },
  { value: "unarchive", label: "Restore from archive" },
  { value: "delete", label: "Delete permanently…" },
];

export function ProductsListView() {
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const canManage = useCan("products", "manage");
  const categoryOptions = useCategoryOptions();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("active");
  const [stock, setStock] = useState(params.get("stock") ?? "");
  const [ordering, setOrdering] = useState("-updated_at");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [bulk, setBulk] = useState("");
  const [bulkCategory, setBulkCategory] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const search = useDebounced(q);

  const query = { q: search, category, status, stock, ordering, page, page_size: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["admin", "products", query],
    queryFn: () => adminApi.products(query),
    placeholderData: keepPreviousData,
  });
  const runBulk = useMutation({
    mutationFn: () => adminApi.bulkProducts({ ids: [...selected].map(Number), action: bulk, category: bulkCategory ? Number(bulkCategory) : undefined }),
    onSuccess: (res) => {
      setMessage(`${res.updated} product${res.updated === 1 ? "" : "s"} updated.`);
      setSelected(new Set());
      setBulk("");
      setBulkCategory("");
      setConfirmOpen(false);
      queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => setMessage(apiErrorMessage(e)),
  });
  const needsConfirm = bulk === "delete" || bulk === "set_category";
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
    setSelected(new Set());
  };

  return (
    <RequireAccess module="products">
      <AdminPageHeader
        title="Products"
        description="Draft products are hidden from the store. Archived products are kept for order history but hidden everywhere."
        actions={canManage && <Button href="/admin/products/new" leftIcon={<MdAdd aria-hidden />}>Add product</Button>}
      />
      <FilterBar>
        <SearchInput value={q} onChange={reset(setQ)} placeholder="Search name or SKU" />
        <FilterSelect label="Category" value={category} onChange={reset(setCategory)} options={categoryOptions} placeholder="All categories" />
        <FilterSelect
          label="Status"
          value={status}
          onChange={reset(setStatus)}
          options={[
            { value: "active", label: "Published & drafts" },
            { value: "published", label: "Published" },
            { value: "draft", label: "Drafts" },
            { value: "archived", label: "Archived" },
            { value: "all", label: "Everything" },
          ]}
        />
        <FilterSelect
          label="Stock"
          value={stock}
          onChange={reset(setStock)}
          options={[
            { value: "ok", label: "In stock" },
            { value: "low", label: "Low stock" },
            { value: "out", label: "Out of stock" },
          ]}
          placeholder="Any stock"
        />
      </FilterBar>

      {canManage && selected.size > 0 && (
        <Card tone="low" padding="md" className="mb-gutter-md flex flex-wrap items-center gap-gutter-sm">
          <span className="text-label-lg">{selected.size} selected</span>
          <Select aria-label="Bulk action" compact className="w-56" value={bulk} onChange={(e) => setBulk(e.target.value)} options={BULK_ACTIONS} placeholder="Choose an action" />
          <Button size="sm" disabled={!bulk} loading={runBulk.isPending} onClick={() => (needsConfirm ? setConfirmOpen(true) : runBulk.mutate())} aria-haspopup={needsConfirm ? "dialog" : undefined}>
            Apply
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear selection
          </Button>
        </Card>
      )}
      {message && (
        <p role="status" className="mb-gutter-md rounded-sm bg-surface-container-low px-3 py-2 text-body-sm">
          {message}
        </p>
      )}

      <DataTable
        caption="Products"
        rows={data?.results}
        loading={isLoading || isFetching}
        getRowId={(p) => p.id}
        rowHref={(p) => `/admin/products/${p.id}`}
        selectable={canManage}
        selected={selected}
        onSelectedChange={setSelected}
        ordering={ordering}
        onOrderingChange={reset(setOrdering)}
        empty="No products match these filters."
        columns={[
          {
            key: "name",
            header: "Product",
            sortKey: "name",
            cell: (p) => (
              <span className="flex items-center gap-gutter-sm">
                {p.image ? (
                  <Image src={p.image} alt="" width={40} height={48} className="h-12 w-10 shrink-0 rounded-sm border border-outline-variant object-cover" />
                ) : (
                  <span className="h-12 w-10 shrink-0 rounded-sm bg-surface-container" />
                )}
                <span>
                  {p.name}
                  {p.is_featured && <MdStar aria-label="Featured" className="ml-1 inline text-accent" />}
                </span>
              </span>
            ),
          },
          { key: "sku", header: "SKU", sortKey: "sku", cell: (p) => <span className="font-mono text-mono-sm">{p.sku}</span>, hideOnMobile: true },
          { key: "category", header: "Category", cell: (p) => p.category_name, hideOnMobile: true },
          { key: "price", header: "Price", sortKey: "price", align: "right", cell: (p) => <Money value={p.price} /> },
          { key: "stock", header: "Stock", sortKey: "stock", cell: (p) => <StockBadge status={p.stock_status} stock={p.stock} /> },
          {
            key: "status",
            header: "Status",
            cell: (p) => (
              <span className="flex flex-wrap gap-1">
                <ProductStatusBadge status={p.status} />
                {p.is_bestseller && <Badge tone="secondary">Bestseller</Badge>}
              </span>
            ),
          },
        ]}
        footer={data && <Pagination page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />}
      />

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={bulk === "delete" ? "Delete products permanently?" : "Move to category"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button disabled={bulk === "set_category" && !bulkCategory} loading={runBulk.isPending} onClick={() => runBulk.mutate()}>
              {bulk === "delete" ? `Delete ${selected.size}` : "Move"}
            </Button>
          </>
        }
      >
        {bulk === "delete" ? (
          <p className="text-body-md">
            This removes {selected.size} product{selected.size === 1 ? "" : "s"} for good. Past orders keep their line items. If you might sell them again, archive instead.
          </p>
        ) : (
          <FilterSelect label="New category" value={bulkCategory} onChange={setBulkCategory} options={categoryOptions} placeholder="Choose a category" />
        )}
      </Modal>
    </RequireAccess>
  );
}

/* ---------- Product form ---------- */
interface FormValues {
  name: string;
  slug: string;
  sku: string;
  category: string;
  specs: string;
  description: string;
  price: string;
  compare_at_price: string;
  cost_price: string;
  initial_stock: string;
  low_stock_threshold: string;
  is_active: boolean;
  is_featured: boolean;
  is_bestseller: boolean;
  badge_label: string;
  badge_tone: string;
  popularity: string;
  video_url: string;
  options: { name: string; values: string; display: string }[];
  attributes: { key: string; value: string }[];
}

const money = Yup.number().typeError("Enter a number").min(0, "Can't be negative");
const productSchema = Yup.object({
  name: Yup.string().trim().required("Name is required"),
  category: Yup.string().required("Choose a category"),
  price: money.required("Price is required"),
  compare_at_price: money
    .transform((v, raw) => (raw === "" ? undefined : v))
    .test("higher", "Must be higher than the price", function (v) {
      return v === undefined || v > Number(this.parent.price);
    }),
  cost_price: money.transform((v, raw) => (raw === "" ? undefined : v)),
  initial_stock: Yup.number().typeError("Enter a whole number").integer().min(0),
  low_stock_threshold: Yup.number().typeError("Enter a whole number").integer().min(0).required(),
  video_url: Yup.string().url("Enter a full URL starting with https://"),
  options: Yup.array().of(
    Yup.object({
      name: Yup.string().trim().required("Name the option"),
      values: Yup.string().trim().required("Add at least one value"),
    }),
  ),
});

function toValues(p?: AdminProductDetail): FormValues {
  return {
    name: p?.name ?? "",
    slug: p?.slug ?? "",
    sku: p?.sku ?? "",
    category: p ? String(p.category) : "",
    specs: p?.specs ?? "",
    description: p?.description ?? "",
    price: p ? String(p.price) : "",
    compare_at_price: p?.compare_at_price != null ? String(p.compare_at_price) : "",
    cost_price: p?.cost_price != null ? String(p.cost_price) : "",
    initial_stock: "0",
    low_stock_threshold: String(p?.low_stock_threshold ?? 5),
    is_active: p?.is_active ?? false,
    is_featured: p?.is_featured ?? false,
    is_bestseller: p?.is_bestseller ?? false,
    badge_label: p?.badge_label ?? "",
    badge_tone: p?.badge_tone ?? "neutral",
    popularity: String(p?.popularity ?? 0),
    video_url: p?.video_url ?? "",
    options: p?.options.map((o) => ({ name: o.name, values: o.values.join(", "), display: o.display })) ?? [],
    attributes: p?.attributes ?? [],
  };
}

function toPayload(v: FormValues, isNew: boolean) {
  return {
    name: v.name.trim(),
    slug: v.slug.trim(),
    sku: v.sku.trim(),
    category: Number(v.category),
    specs: v.specs,
    description: v.description,
    price: v.price,
    compare_at_price: v.compare_at_price === "" ? null : v.compare_at_price,
    cost_price: v.cost_price === "" ? null : v.cost_price,
    low_stock_threshold: Number(v.low_stock_threshold),
    is_active: v.is_active,
    is_featured: v.is_featured,
    is_bestseller: v.is_bestseller,
    badge_label: v.badge_label,
    badge_tone: v.badge_tone,
    popularity: Number(v.popularity) || 0,
    video_url: v.video_url,
    options: v.options.map((o) => ({
      name: o.name.trim(),
      values: o.values.split(",").map((x) => x.trim()).filter(Boolean),
      display: o.display,
    })),
    attributes: v.attributes.filter((a) => a.key.trim() && a.value.trim()),
    ...(isNew ? { initial_stock: Number(v.initial_stock) || 0 } : {}),
  };
}

function OptionsEditor() {
  const { values } = useFormikContext<FormValues>();
  return (
    <FieldArray name="options">
      {({ push, remove }) => (
        <div className="flex flex-col gap-gutter-md">
          {values.options.map((_, i) => (
            <div key={i} className="grid grid-cols-1 items-start gap-gutter-sm rounded-sm border border-outline-variant p-gutter-md sm:grid-cols-[1fr_2fr_auto_auto]">
              <TextField name={`options.${i}.name`} label="Option" placeholder="e.g. Length" />
              <TextField name={`options.${i}.values`} label="Values (comma separated)" placeholder='e.g. 16", 18", 20"' />
              <SelectField
                name={`options.${i}.display`}
                label="Show as"
                options={[
                  { value: "pills", label: "Buttons" },
                  { value: "select", label: "Dropdown" },
                ]}
              />
              <IconButton label="Remove option" icon={<MdDeleteOutline />} variant="ghost" className="sm:mt-6" onClick={() => remove(i)} />
            </div>
          ))}
          <Button variant="outline" size="sm" className="self-start" leftIcon={<MdAdd aria-hidden />} onClick={() => push({ name: "", values: "", display: "pills" })}>
            Add option
          </Button>
        </div>
      )}
    </FieldArray>
  );
}

function AttributesEditor() {
  const { values } = useFormikContext<FormValues>();
  return (
    <FieldArray name="attributes">
      {({ push, remove }) => (
        <div className="flex flex-col gap-gutter-sm">
          {values.attributes.map((_, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-start gap-gutter-sm">
              <TextField name={`attributes.${i}.key`} aria-label="Filter key" placeholder="Filter key, e.g. texture" />
              <TextField name={`attributes.${i}.value`} aria-label="Filter value" placeholder="Value, e.g. body-wave" />
              <IconButton label="Remove filter tag" icon={<MdDeleteOutline />} variant="ghost" onClick={() => remove(i)} />
            </div>
          ))}
          <Button variant="outline" size="sm" className="self-start" leftIcon={<MdAdd aria-hidden />} onClick={() => push({ key: "", value: "" })}>
            Add filter tag
          </Button>
        </div>
      )}
    </FieldArray>
  );
}

function ImagesManager({ product }: { product: AdminProductDetail }) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const refresh = (images: AdminProductDetail["images"]) => {
    queryClient.setQueryData<AdminProductDetail>(["admin", "product", String(product.id)], (old) => (old ? { ...old, images } : old));
    queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
  };
  const uploadFiles = useMutation({
    mutationFn: (files: File[]) => adminApi.uploadImages(product.id, files),
    onSuccess: (images) => {
      setError(null);
      refresh(images);
    },
    onError: (e) => setError(apiErrorMessage(e, "Upload failed.")),
  });
  const addUrl = useMutation({
    mutationFn: () => adminApi.addImageUrl(product.id, url),
    onSuccess: (images) => {
      setUrl("");
      setError(null);
      refresh(images);
    },
    onError: (e) => setError(apiErrorMessage(e, "Couldn't add that image.")),
  });
  const remove = useMutation({
    mutationFn: (imageId: number) => adminApi.deleteImage(product.id, imageId),
    onSuccess: (_, imageId) => refresh(product.images.filter((i) => i.id !== imageId)),
  });

  return (
    <div className="flex flex-col gap-gutter-md">
      {error && (
        <p role="alert" className="rounded-sm bg-error-container px-3 py-2 text-body-sm text-on-error-container">
          {error}
        </p>
      )}
      <div className="grid grid-cols-3 gap-gutter-sm sm:grid-cols-4">
        {product.images.map((img, i) => (
          <div key={img.id} className="group relative aspect-[3/4] overflow-hidden rounded-sm border border-outline-variant bg-surface-container">
            <Image src={img.src} alt={img.alt || product.name} fill sizes="160px" className="object-cover" />
            {i === 0 && <Badge className="absolute left-1 top-1">Main</Badge>}
            <IconButton
              label="Remove image"
              icon={<MdDeleteOutline />}
              size="sm"
              className="absolute right-1 top-1 bg-surface-container-lowest"
              onClick={() => remove.mutate(img.id)}
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-outline text-label-md text-on-surface-variant hover:border-primary hover:text-primary cursor-pointer"
        >
          <MdUploadFile aria-hidden className="text-[28px]" />
          {uploadFiles.isPending ? "Uploading…" : "Upload"}
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) uploadFiles.mutate(files);
          e.target.value = "";
        }}
      />
      <div className="flex gap-gutter-xs">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="…or paste an image URL"
          aria-label="Image URL"
          className="flex-1 rounded-sm border border-outline-variant px-3 py-2 text-body-sm"
        />
        <Button variant="outline" size="sm" disabled={!url} loading={addUrl.isPending} onClick={() => addUrl.mutate()}>
          Add
        </Button>
      </div>
      <p className="text-body-sm text-on-surface-variant">The first image is the main one shown on cards. JPG, PNG or WebP up to 8 MB.</p>
    </div>
  );
}

export function ProductFormView({ id }: { id?: string }) {
  const isNew = !id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const canManage = useCan("products", "manage");
  const categoryOptions = useCategoryOptions();
  const { data: product, isLoading } = useQuery({
    queryKey: ["admin", "product", id],
    queryFn: () => adminApi.product(id!),
    enabled: !isNew,
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const del = useMutation({
    mutationFn: () => adminApi.deleteProduct(product!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
      router.push("/admin/products");
    },
  });

  if (!isNew && (isLoading || !product)) return <Skeleton className="h-96" />;

  return (
    <RequireAccess module="products">
      <AdminPageHeader
        back={{ href: "/admin/products", label: "All products" }}
        title={isNew ? "Add product" : product!.name}
        description={!isNew && <span className="font-mono">{product!.sku}</span>}
        actions={!isNew && <ProductStatusBadge status={product!.status} />}
      />
      <Formik<FormValues>
        initialValues={toValues(product)}
        enableReinitialize
        validationSchema={productSchema}
        onSubmit={async (values, { setStatus }) => {
          setStatus(undefined);
          try {
            const payload = toPayload(values, isNew);
            const saved = isNew ? await adminApi.createProduct(payload) : await adminApi.updateProduct(product!.id, payload);
            queryClient.setQueryData(["admin", "product", String(saved.id)], saved);
            queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
            if (isNew) router.push(`/admin/products/${saved.id}?created=1`);
            else setStatus({ success: "Saved." });
          } catch (e) {
            setStatus({ error: apiErrorMessage(e, "Couldn't save the product.") });
          }
        }}
      >
        <Form noValidate>
          <fieldset disabled={!canManage} className="grid grid-cols-1 gap-gutter-lg xl:grid-cols-3">
            <div className="flex flex-col gap-gutter-lg xl:col-span-2">
              <Panel title="Details">
                <div className="flex flex-col gap-gutter-md">
                  <TextField name="name" label="Name" />
                  <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                    <SelectField name="category" label="Category" options={categoryOptions} placeholder="Choose a category" />
                    <TextField name="specs" label="Short spec line" hint="Shown on product cards." placeholder="13x6 HD Lace · 180% Density" />
                  </div>
                  <TextAreaField name="description" label="Description" rows={5} />
                  <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
                    <TextField name="sku" label="SKU" hint={isNew ? "Leave empty to generate one." : undefined} mono />
                    <TextField name="slug" label="URL slug" hint={isNew ? "Leave empty to use the name." : `/products/${product!.slug}`} />
                  </div>
                </div>
              </Panel>
              <Panel title="Variations">
                <p className="mb-gutter-md text-body-sm text-on-surface-variant">Choices shoppers make, such as length, cap size or ring size. Every option must be chosen before adding to the bag.</p>
                <OptionsEditor />
              </Panel>
              <Panel title="Filter tags">
                <p className="mb-gutter-md text-body-sm text-on-surface-variant">
                  Used by the collection sidebar filters. The key must match a filter (e.g. <code className="font-mono">laceType</code>, <code className="font-mono">texture</code>,{" "}
                  <code className="font-mono">material</code>).
                </p>
                <AttributesEditor />
              </Panel>
              {!isNew && (
                <Panel title="Images">
                  <ImagesManager product={product!} />
                </Panel>
              )}
            </div>

            <div className="flex flex-col gap-gutter-lg">
              {canManage && (
                <Card padding="lg" className="flex flex-col gap-gutter-sm">
                  <FormStatus />
                  <SubmitButton fullWidth>{isNew ? "Create product" : "Save changes"}</SubmitButton>
                  {!isNew && (
                    <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
                      Delete product
                    </Button>
                  )}
              <Panel title="Visibility">
                <div className="flex flex-col gap-gutter-sm">
                  <CheckboxField name="is_active" label="Published (visible in the store)" textSize="md" />
                  <CheckboxField name="is_featured" label="Featured" textSize="md" />
                  <CheckboxField name="is_bestseller" label="Bestseller" textSize="md" />
                  <div className="mt-gutter-sm grid grid-cols-2 gap-gutter-sm">
                    <TextField name="badge_label" label="Badge text" placeholder="New Drop" />
                    <SelectField
                      name="badge_tone"
                      label="Badge colour"
                      options={[
                        { value: "neutral", label: "Plain" },
                        { value: "secondary", label: "Gold" },
                        { value: "success", label: "Green" },
                      ]}
                    />
                  </div>
                  <TextField name="popularity" label="Sort weight" type="number" hint="Higher shows first under Popularity." />
                </div>
              </Panel>
              <Panel title="Pricing">
                <div className="flex flex-col gap-gutter-md">
                  <TextField name="price" label="Price" type="number" step="0.01" inputMode="decimal" />
                  <TextField name="compare_at_price" label="Original price" type="number" step="0.01" inputMode="decimal" hint="Shown struck through when higher than the price." />
                  <TextField name="cost_price" label="Cost per item" type="number" step="0.01" inputMode="decimal" hint="Private. Used for inventory value." />
                </div>
              </Panel>
              <Panel title="Inventory">
                <div className="flex flex-col gap-gutter-md">
                  {isNew ? (
                    <TextField name="initial_stock" label="Opening stock" type="number" min={0} />
                  ) : (
                    <p className="text-body-md">
                      <span className="text-title-lg tabular-nums">{product!.stock}</span> in stock ·{" "}
                      <Link href={`/admin/inventory?product=${product!.id}`} className="text-secondary underline">
                        Adjust in Inventory
                      </Link>
                    </p>
                  )}
                  <TextField name="low_stock_threshold" label="Low-stock alert at" type="number" min={0} />
                </div>
              </Panel>
                </Card>
              )}
            </div>
          </fieldset>
        </Form>
      </Formik>
      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this product?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button loading={del.isPending} onClick={() => del.mutate()}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-body-md">
          This can&apos;t be undone. Past orders keep their line items. To hide it but keep it, untick Published or archive it from the product list instead.
        </p>
        {del.error && <p className="mt-gutter-sm text-body-sm text-error">{apiErrorMessage(del.error)}</p>}
      </Modal>
    </RequireAccess>
  );
}
