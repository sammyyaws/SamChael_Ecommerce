"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik } from "formik";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { MdPrint } from "react-icons/md";
import * as Yup from "yup";
import { CheckboxField, FormStatus, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/forms";
import { Badge, Button, Card, Skeleton } from "@/components/ui";
import { siteConfig } from "@/config/site";
import { useCan, useDebounced } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { adminApi } from "@/services/admin";
import type { AdminOrderDetail, OrderStatus } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { DeliveryPanelBody, PAYMENT_LABELS, PaymentPanelBody, PaymentStatusBadge, PickupPanelBody } from "./orderOps";
import { AdminPageHeader, DateRangeFilter, DateTime, DefinitionList, FilterBar, FilterSelect, Money, OrderStatusBadge, Pagination, Panel, SearchInput } from "./ui";

export const ORDER_STATUSES: { value: OrderStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "ready", label: "Ready for fulfilment" },
  { value: "shipped", label: "Shipped" },
  { value: "ready_for_pickup", label: "Ready for pickup" },
  { value: "delivered", label: "Delivered" },
  { value: "picked_up", label: "Picked up" },
  { value: "cancelled", label: "Cancelled" },
  { value: "returned", label: "Returned" },
  { value: "refunded", label: "Refunded" },
];
const PAGE_SIZE = 20;

/* ---------- Orders list ---------- */
export function OrdersListView() {
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [fulfilment, setFulfilment] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  const query = { q: search, status, fulfilment, from: range.from, to: range.to, page, page_size: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["admin", "orders", query],
    queryFn: () => adminApi.orders(query),
    placeholderData: keepPreviousData,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <RequireAccess module="orders">
      <AdminPageHeader title="Orders" description="Search by order reference, customer name, email or phone." />
      <FilterBar>
        <SearchInput value={q} onChange={reset(setQ)} placeholder="Search orders" />
        <FilterSelect label="Status" value={status} onChange={reset(setStatus)} options={ORDER_STATUSES} placeholder="All statuses" />
        <FilterSelect
          label="Fulfilment"
          value={fulfilment}
          onChange={reset(setFulfilment)}
          options={[
            { value: "delivery", label: "Home delivery" },
            { value: "pickup", label: "Store pickup" },
          ]}
          placeholder="All"
        />
        <DateRangeFilter from={range.from} to={range.to} onChange={reset(setRange)} presets={false} />
        {(q || status || fulfilment || range.from || range.to) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ("");
              setStatus("");
              setFulfilment("");
              setRange({ from: "", to: "" });
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        )}
      </FilterBar>
      <DataTable
        caption="Orders"
        rows={data?.results}
        loading={isLoading || isFetching}
        getRowId={(o) => o.reference}
        rowHref={(o) => `/admin/orders/${o.reference}`}
        empty="No orders match these filters."
        columns={[
          { key: "ref", header: "Order", cell: (o) => <span className="font-mono">{o.reference}</span> },
          {
            key: "customer",
            header: "Customer",
            cell: (o) => (
              <div>
                <p>{o.customer_name}</p>
                <p className="text-body-sm text-on-surface-variant">{o.email}</p>
              </div>
            ),
          },
          { key: "status", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} label={o.status_label} /> },
          { key: "items", header: "Items", align: "right", cell: (o) => <span className="tabular-nums">{o.item_count}</span>, hideOnMobile: true },
          { key: "payment", header: "Payment", cell: (o) => (
              <span className="flex flex-col items-start gap-0.5">
                <span>{PAYMENT_LABELS[o.payment_method] ?? o.payment_method}</span>
                <PaymentStatusBadge status={o.payment_status} />
              </span>
            ),
            hideOnMobile: true,
          },
          { key: "total", header: "Total", align: "right", cell: (o) => <Money value={o.total} /> },
          { key: "date", header: "Placed", cell: (o) => <DateTime value={o.created_at} />, hideOnMobile: true },
        ]}
        footer={data && <Pagination page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />}
      />
    </RequireAccess>
  );
}

/* ---------- Order detail ---------- */
function useOrder(reference: string) {
  return useQuery({ queryKey: ["admin", "order", reference], queryFn: () => adminApi.order(reference) });
}

function StatusForm({ order }: { order: AdminOrderDetail }) {
  const queryClient = useQueryClient();
  const options = order.allowed_next;
  if (!options.length) {
    return <p className="text-body-md text-on-surface-variant">This order is {order.status_label.toLowerCase()}. No further status changes are possible.</p>;
  }
  return (
    <Formik
      initialValues={{ status: options[0].value as string, note: "", restock: true, pickup_code: "", collected_by: "", received_by: "" }}
      validationSchema={Yup.object({
        status: Yup.string().required(),
        note: Yup.string().max(255).when("status", {
          is: (s: string) => s === "cancelled" || s === "returned",
          then: (schema) => schema.required("Add a reason so the team knows why"),
        }),
        pickup_code: Yup.string().when("status", {
          is: "picked_up",
          then: (schema) => schema.trim().matches(/^\d{6}$/, "Enter the customer's 6-digit pickup code").required("Enter the customer's 6-digit pickup code"),
        }),
      })}
      onSubmit={async (values, { setStatus, resetForm }) => {
        try {
          const updated = await adminApi.changeOrderStatusFull(order.reference, values);
          queryClient.setQueryData(["admin", "order", order.reference], updated);
          queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
          queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
          resetForm({ values: { status: updated.allowed_next[0]?.value ?? "", note: "", restock: true, pickup_code: "", collected_by: "", received_by: "" } });
          setStatus({ success: `Order moved to ${updated.status_label}.` });
        } catch (e) {
          setStatus({ error: apiErrorMessage(e) });
        }
      }}
    >
      {({ values }) => (
        <Form noValidate className="flex flex-col gap-gutter-md">
          <FormStatus />
          <SelectField name="status" label="Move to" options={options} />
          <TextField name="note" label="Note (shown in history)" placeholder={values.status === "cancelled" ? "Why is it being cancelled?" : "Optional"} />
          {values.status === "picked_up" && (
            <>
              <TextField name="pickup_code" label="Pickup code" inputMode="numeric" maxLength={6} placeholder="6 digits from the customer's email" />
              <TextField name="collected_by" label="Collected by" placeholder="Name, if not the customer" />
            </>
          )}
          {values.status === "ready_for_pickup" && <p className="text-body-sm text-on-surface-variant">The customer gets a 6-digit pickup code by email to show when they collect.</p>}
          {values.status === "delivered" && <TextField name="received_by" label="Received by" placeholder="Who took the parcel (optional)" />}
          {values.status === "returned" && <CheckboxField name="restock" label="Put the returned items back in stock" textSize="md" />}
          {values.status === "cancelled" && <p className="text-body-sm text-on-surface-variant">Cancelling puts the items back in stock.</p>}
          <SubmitButton variant={values.status === "cancelled" ? "outline" : "primary"}>Update status</SubmitButton>
        </Form>
      )}
    </Formik>
  );
}

function NotesForm({ order }: { order: AdminOrderDetail }) {
  const queryClient = useQueryClient();
  return (
    <Formik
      initialValues={{ notes: order.notes }}
      enableReinitialize
      onSubmit={async ({ notes }, { setStatus }) => {
        try {
          const updated = await adminApi.updateOrderNotes(order.reference, notes);
          queryClient.setQueryData(["admin", "order", order.reference], updated);
          setStatus({ success: "Notes saved." });
        } catch (e) {
          setStatus({ error: apiErrorMessage(e) });
        }
      }}
    >
      <Form className="flex flex-col gap-gutter-sm">
        <FormStatus />
        <TextAreaField name="notes" label="Internal notes" hint="Only staff can see these." rows={3} />
        <SubmitButton variant="outline" size="sm" className="self-start">
          Save notes
        </SubmitButton>
      </Form>
    </Formik>
  );
}

function OrderLines({ order }: { order: AdminOrderDetail }) {
  return (
    <>
      <ul className="divide-y divide-outline-variant">
        {order.items.map((i) => (
          <li key={i.id} className="flex gap-gutter-md py-gutter-sm">
            {i.image ? (
              <Image src={i.image} alt="" width={56} height={68} className="h-[68px] w-14 shrink-0 rounded-sm border border-outline-variant object-cover print:hidden" />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="text-title-md">{i.product ? <Link href={`/admin/products/${i.product}`} className="hover:underline print:no-underline">{i.name}</Link> : i.name}</p>
              <p className="font-mono text-mono-sm text-on-surface-variant">
                {i.sku}
                {Object.values(i.options).length ? ` · ${Object.values(i.options).join(" · ")}` : ""}
              </p>
              {i.bundle && <Badge tone="muted" className="mt-1">Bundle: {i.bundle}</Badge>}
            </div>
            <div className="text-right text-body-sm">
              <p className="tabular-nums">
                {i.quantity} × <Money value={i.unit_price} />
              </p>
              <p className="text-title-md">
                <Money value={i.line_total} />
              </p>
            </div>
          </li>
        ))}
      </ul>
      <dl className="mt-gutter-md flex flex-col gap-1 border-t border-outline-variant pt-gutter-md text-body-md">
        {[
          ["Subtotal", order.subtotal],
          order.discount ? [`Discount${order.promo_code ? ` (${order.promo_code})` : ""}`, -order.discount] : null,
          ["Shipping", order.shipping],
          ["Tax", order.tax],
        ]
          .filter((r): r is [string, number] => r !== null)
          .map(([label, value]) => (
            <div key={label} className="flex justify-between text-on-surface-variant">
              <dt>{label}</dt>
              <dd>
                <Money value={value} />
              </dd>
            </div>
          ))}
        <div className="mt-1 flex justify-between border-t border-outline-variant pt-gutter-sm text-title-lg">
          <dt>Total</dt>
          <dd>
            <Money value={order.total} />
          </dd>
        </div>
      </dl>
    </>
  );
}

export function OrderDetailView({ reference }: { reference: string }) {
  const { data: order, isLoading, error } = useOrder(reference);
  const canManage = useCan("orders", "manage");

  return (
    <RequireAccess module="orders">
      {isLoading ? (
        <Skeleton className="h-96" />
      ) : !order ? (
        <Card padding="xl">{apiErrorMessage(error, "Order not found.")}</Card>
      ) : (
        <>
          <AdminPageHeader
            back={{ href: "/admin/orders", label: "All orders" }}
            title={
              <span className="flex flex-wrap items-center gap-gutter-sm">
                <span className="font-mono">{order.reference}</span>
                <OrderStatusBadge status={order.status} label={order.status_label} />
              </span>
            }
            description={
              <>
                Placed <DateTime value={order.created_at} /> · {order.fulfilment_method === "pickup" ? "Store pickup" : "Home delivery"}
              </>
            }
            actions={
              <Button href={`/admin/orders/${order.reference}/invoice`} variant="outline" leftIcon={<MdPrint aria-hidden />}>
                Invoice
              </Button>
            }
          />
          <div className="grid grid-cols-1 gap-gutter-lg xl:grid-cols-3">
            <div className="flex flex-col gap-gutter-lg xl:col-span-2">
              <Panel title={`Items (${order.item_count})`}>
                <OrderLines order={order} />
              </Panel>
              <Panel title="History">
                <ol className="relative flex flex-col gap-gutter-md border-l border-outline-variant pl-gutter-lg">
                  {[...order.events].reverse().map((e, i) => (
                    <li key={i} className="relative">
                      <span aria-hidden className="absolute -left-[29px] top-1.5 size-2.5 rounded-full border-2 border-surface-container-lowest bg-secondary" />
                      <p className="text-title-md">{e.to_label}</p>
                      <p className="text-body-sm text-on-surface-variant">
                        <DateTime value={e.created_at} />
                        {e.actor ? ` · ${e.actor}` : " · customer"}
                      </p>
                      {e.note && <p className="mt-1 text-body-md">{e.note}</p>}
                    </li>
                  ))}
                </ol>
              </Panel>
            </div>
            <div className="flex flex-col gap-gutter-lg">
              {canManage && (
                <Panel title="Update status">
                  <StatusForm order={order} />
                </Panel>
              )}
              <Panel title="Customer">
                <DefinitionList
                  items={[
                    {
                      label: "Name",
                      value: order.customer ? <Link href={`/admin/customers/${order.customer.id}`} className="underline">{order.customer_name}</Link> : `${order.customer_name} (guest)`,
                    },
                    { label: "Email", value: <a href={`mailto:${order.email}`} className="underline">{order.email}</a> },
                    { label: "Phone", value: <a href={`tel:${order.phone}`} className="underline">{order.phone}</a> },
                  ]}
                />
              </Panel>
              <Panel title={order.fulfilment_method === "pickup" ? "Store pickup" : "Delivery"}>
                {order.fulfilment_method === "pickup" ? <PickupPanelBody order={order} /> : <DeliveryPanelBody order={order} />}
              </Panel>
              <Panel title="Payment">
                <PaymentPanelBody order={order} />
              </Panel>
              {canManage && (
                <Panel title="Notes">
                  <NotesForm order={order} />
                </Panel>
              )}
            </div>
          </div>
        </>
      )}
    </RequireAccess>
  );
}

/* ---------- Invoice ---------- */
export function InvoiceView({ reference }: { reference: string }) {
  const { data: order, isLoading } = useOrder(reference);
  if (isLoading || !order) return <Skeleton className="h-96" />;
  return (
    <RequireAccess module="orders">
      <div className="mb-gutter-lg flex items-center justify-between print:hidden">
        <Link href={`/admin/orders/${order.reference}`} className="text-label-md text-on-surface-variant hover:text-primary">
          ← Back to order
        </Link>
        <Button leftIcon={<MdPrint aria-hidden />} onClick={() => window.print()}>
          Print
        </Button>
      </div>
      <Card padding="xl" className="mx-auto max-w-3xl print:border-0 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-gutter-lg border-b border-outline-variant pb-gutter-lg">
          <div>
            <p className="font-display text-headline-md">{siteConfig.wordmark}</p>
            <p className="text-body-sm text-on-surface-variant">{siteConfig.description}</p>
          </div>
          <div className="text-right">
            <p className="text-title-lg">Invoice</p>
            <p className="font-mono">{order.reference}</p>
            <p className="text-body-sm text-on-surface-variant">
              <DateTime value={order.created_at} dateOnly />
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-gutter-lg py-gutter-lg text-body-md">
          <div>
            <p className="text-label-md text-on-surface-variant">Bill & ship to</p>
            <p>{order.customer_name}</p>
            <p>{order.street}</p>
            <p>
              {order.city} {order.postal_code}
            </p>
            <p>{order.email}</p>
            <p>{order.phone}</p>
          </div>
          <div className="text-right">
            <p className="text-label-md text-on-surface-variant">Payment</p>
            <p>{PAYMENT_LABELS[order.payment_method]}</p>
            <p className="capitalize">{order.payment_status}</p>
            <p className="mt-gutter-sm text-label-md text-on-surface-variant">Status</p>
            <p>{order.status_label}</p>
          </div>
        </div>
        <OrderLines order={order} />
        <p className="mt-gutter-xl text-center text-body-sm text-on-surface-variant">Thank you for shopping with {siteConfig.name}.</p>
      </Card>
    </RequireAccess>
  );
}
