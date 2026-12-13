"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik } from "formik";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import * as Yup from "yup";
import { FormStatus, SelectField, SubmitButton, TextField } from "@/components/forms";
import { Button } from "@/components/ui";
import { useCan, useDebounced } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/utils";
import { adminApi } from "@/services/admin";
import type { AdminProduct } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { AdminPageHeader, DateTime, FilterBar, FilterSelect, Modal, Money, Pagination, SearchInput, StatCard, StockBadge } from "./ui";

const REASONS = [
  { value: "arrival", label: "New stock arrival" },
  { value: "return", label: "Customer return (back to stock)" },
  { value: "damaged", label: "Damaged / write off" },
  { value: "adjustment", label: "Stock count (set exact amount)" },
];
const MOVEMENT_REASONS = [...REASONS, { value: "sale", label: "Sold" }, { value: "release", label: "Released (order cancelled)" }];
const PAGE_SIZE = 20;

function AdjustForm({ product, onDone }: { product: AdminProduct; onDone: () => void }) {
  const queryClient = useQueryClient();
  return (
    <Formik
      initialValues={{ reason: "arrival", quantity: "", note: "" }}
      validationSchema={Yup.object({
        quantity: Yup.number().typeError("Enter a whole number").integer().min(0).required("Enter a quantity"),
        note: Yup.string().max(255),
      })}
      onSubmit={async (v, { setStatus }) => {
        try {
          await adminApi.adjustStock({ product: product.id, reason: v.reason, quantity: Number(v.quantity), note: v.note });
          queryClient.invalidateQueries({ queryKey: ["admin"] });
          onDone();
        } catch (e) {
          setStatus({ error: apiErrorMessage(e) });
        }
      }}
    >
      {({ values }) => {
        const q = Number(values.quantity) || 0;
        const after = values.reason === "adjustment" ? q : values.reason === "damaged" ? product.stock - q : product.stock + q;
        return (
          <Form noValidate className="flex flex-col gap-gutter-md">
            <FormStatus />
            <p className="text-body-md">
              <strong>{product.name}</strong> · currently <span className="tabular-nums">{product.stock}</span> in stock
            </p>
            <SelectField name="reason" label="What happened?" options={REASONS} />
            <TextField
              name="quantity"
              type="number"
              min={0}
              label={values.reason === "adjustment" ? "Counted stock" : values.reason === "damaged" ? "Units to remove" : "Units to add"}
            />
            <TextField name="note" label="Note" placeholder="e.g. supplier invoice number" />
            {values.quantity !== "" && (
              <p className={after < 0 ? "text-body-sm text-error" : "text-body-sm text-on-surface-variant"}>
                Stock after: <span className="tabular-nums">{after}</span>
                {after < 0 && " (can't go below zero)"}
              </p>
            )}
            <SubmitButton>Record</SubmitButton>
          </Form>
        );
      }}
    </Formik>
  );
}

export function InventoryView() {
  const params = useSearchParams();
  const canManage = useCan("inventory", "manage");
  const productFilter = params.get("product") ?? "";
  const [q, setQ] = useState("");
  const [stock, setStock] = useState("");
  const [page, setPage] = useState(1);
  const [movePage, setMovePage] = useState(1);
  const [reason, setReason] = useState("");
  const [adjusting, setAdjusting] = useState<AdminProduct | null>(null);
  const search = useDebounced(q);

  const summary = useQuery({ queryKey: ["admin", "inventory", "summary"], queryFn: adminApi.inventorySummary });
  const listQuery = { q: search, stock, ordering: "stock", page, page_size: PAGE_SIZE, status: "active" };
  const products = useQuery({
    queryKey: ["admin", "products", "inventory", listQuery],
    queryFn: () => adminApi.products(listQuery),
    placeholderData: keepPreviousData,
  });
  const moveQuery = { product: productFilter, reason, page: movePage, page_size: PAGE_SIZE };
  const movements = useQuery({
    queryKey: ["admin", "movements", moveQuery],
    queryFn: () => adminApi.stockMovements(moveQuery),
    placeholderData: keepPreviousData,
  });
  const s = summary.data;

  return (
    <RequireAccess module="inventory">
      <AdminPageHeader
        title="Inventory"
        description="Stock goes down when an order is placed and comes back when it's cancelled. Record arrivals, damage and stock counts here so every change is tracked."
      />
      <div className="mb-gutter-lg grid grid-cols-2 gap-gutter-md lg:grid-cols-5">
        <StatCard label="Units in stock" value={s?.units.toLocaleString() ?? "—"} hint={s ? `${s.products} products` : undefined} loading={summary.isLoading} />
        <StatCard
          label="Value at cost"
          value={s ? formatPrice(s.cost_value) : "—"}
          hint={s?.missing_cost ? `${s.missing_cost} without a cost use the price` : undefined}
          loading={summary.isLoading}
        />
        <StatCard label="Value at retail" value={s ? formatPrice(s.retail_value) : "—"} loading={summary.isLoading} />
        <StatCard label="Low stock" value={s?.low_stock ?? "—"} tone={s?.low_stock ? "warning" : undefined} loading={summary.isLoading} />
        <StatCard label="Out of stock" value={s?.out_of_stock ?? "—"} tone={s?.out_of_stock ? "danger" : undefined} loading={summary.isLoading} />
      </div>

      <h2 className="mb-gutter-sm text-title-lg">Stock levels</h2>
      <FilterBar>
        <SearchInput value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Search name or SKU" />
        <FilterSelect
          label="Stock"
          value={stock}
          onChange={(v) => (setStock(v), setPage(1))}
          options={[
            { value: "low", label: "Low stock" },
            { value: "out", label: "Out of stock" },
            { value: "ok", label: "In stock" },
          ]}
          placeholder="All"
        />
      </FilterBar>
      <DataTable
        caption="Stock levels"
        rows={products.data?.results}
        loading={products.isLoading}
        getRowId={(p) => p.id}
        rowHref={(p) => `/admin/products/${p.id}`}
        empty="No products match."
        columns={[
          { key: "name", header: "Product", cell: (p) => p.name },
          { key: "sku", header: "SKU", cell: (p) => <span className="font-mono text-mono-sm">{p.sku}</span>, hideOnMobile: true },
          { key: "stock", header: "Stock", cell: (p) => <StockBadge status={p.stock_status} stock={p.stock} /> },
          { key: "threshold", header: "Alert at", align: "right", cell: (p) => <span className="tabular-nums">{p.low_stock_threshold}</span>, hideOnMobile: true },
          { key: "cost", header: "Unit cost", align: "right", cell: (p) => <Money value={p.cost_price} />, hideOnMobile: true },
          {
            key: "value",
            header: "Value",
            align: "right",
            cell: (p) => <Money value={p.stock * Number(p.cost_price ?? p.price)} />,
            hideOnMobile: true,
          },
          {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "right",
            cell: (p) =>
              canManage && (
                <Button size="sm" variant="outline" onClick={() => setAdjusting(p)}>
                  Adjust
                </Button>
              ),
          },
        ]}
        footer={products.data && <Pagination page={page} pageSize={PAGE_SIZE} count={products.data.count} onPage={setPage} />}
      />

      <div className="mb-gutter-sm mt-gutter-xl flex flex-wrap items-end justify-between gap-gutter-sm">
        <h2 className="text-title-lg">
          Stock movements
          {productFilter && (
            <span className="ml-gutter-sm text-body-md text-on-surface-variant">
              for one product ·{" "}
              <Link href="/admin/inventory" className="underline">
                show all
              </Link>
            </span>
          )}
        </h2>
        <FilterSelect label="Reason" value={reason} onChange={(v) => (setReason(v), setMovePage(1))} options={MOVEMENT_REASONS} placeholder="All reasons" />
      </div>
      <DataTable
        caption="Stock movements"
        rows={movements.data?.results}
        loading={movements.isLoading}
        getRowId={(m) => m.id}
        empty="No stock movements yet."
        columns={[
          { key: "date", header: "When", cell: (m) => <DateTime value={m.created_at} /> },
          {
            key: "product",
            header: "Product",
            cell: (m) => (
              <Link href={`/admin/inventory?product=${m.product}`} className="hover:underline">
                {m.product_name}
              </Link>
            ),
          },
          { key: "reason", header: "Reason", cell: (m) => m.reason_label },
          {
            key: "change",
            header: "Change",
            align: "right",
            cell: (m) => <span className={m.change < 0 ? "tabular-nums text-error" : "tabular-nums text-success"}>{m.change > 0 ? `+${m.change}` : m.change}</span>,
          },
          { key: "after", header: "After", align: "right", cell: (m) => <span className="tabular-nums">{m.stock_after}</span>, hideOnMobile: true },
          {
            key: "detail",
            header: "Details",
            cell: (m) => (
              <span className="text-body-sm text-on-surface-variant">
                {m.order_reference ? (
                  <Link href={`/admin/orders/${m.order_reference}`} className="font-mono underline">
                    {m.order_reference}
                  </Link>
                ) : (
                  m.note
                )}
                {m.actor_email && <span className="block">{m.actor_email}</span>}
              </span>
            ),
            hideOnMobile: true,
          },
        ]}
        footer={movements.data && <Pagination page={movePage} pageSize={PAGE_SIZE} count={movements.data.count} onPage={setMovePage} />}
      />

      <Modal open={!!adjusting} onClose={() => setAdjusting(null)} title="Adjust stock">
        {adjusting && <AdjustForm product={adjusting} onDone={() => setAdjusting(null)} />}
      </Modal>
    </RequireAccess>
  );
}
