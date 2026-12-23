"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik } from "formik";
import Link from "next/link";
import { useState } from "react";
import * as Yup from "yup";
import { CheckboxField, FormStatus, SubmitButton, TextField } from "@/components/forms";
import { Badge, Card } from "@/components/ui";
import { useCan } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/utils";
import { adminApi } from "@/services/admin";
import type { AdminOrder, DeliveryZone, PickupLocation, PickupLookup, Rider } from "@/types/admin";
import { RequireAccess } from "./AdminShell";
import { DataTable } from "./DataTable";
import { PAYMENT_LABELS, PaymentStatusBadge } from "./orderOps";
import { ResourceManager, type FieldDef } from "./ResourceManager";
import { ActiveBadge, AdminPageHeader, AdminTabs, DateTime, Money, OrderStatusBadge, Panel, useTab } from "./ui";

const TABS = ["queue", "pickup", "riders", "zones", "locations"] as const;
type Tab = (typeof TABS)[number];

function Queue({ title, status, fulfilment, empty }: { title: string; status: string[]; fulfilment: "delivery" | "pickup"; empty: string }) {
  const query = { status, fulfilment, page_size: 50 };
  const { data, isLoading } = useQuery({ queryKey: ["admin", "orders", query], queryFn: () => adminApi.orders(query) });
  return (
    <Panel title={`${title}${data ? ` (${data.count})` : ""}`} bodyClassName="p-0">
      <DataTable<AdminOrder>
        caption={title}
        rows={data?.results}
        loading={isLoading}
        getRowId={(o) => o.reference}
        rowHref={(o) => `/admin/orders/${o.reference}`}
        empty={empty}
        columns={[
          { key: "ref", header: "Order", cell: (o) => <span className="font-mono">{o.reference}</span> },
          { key: "customer", header: "Customer", cell: (o) => <span>{o.customer_name}<span className="block text-body-sm text-on-surface-variant">{o.phone}</span></span> },
          { key: "status", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} label={o.status_label} /> },
          {
            key: "pay",
            header: "Payment",
            cell: (o) => (
              <span className="flex flex-col items-start gap-0.5">
                <span>{PAYMENT_LABELS[o.payment_method] ?? o.payment_method}</span>
                <PaymentStatusBadge status={o.payment_status} />
              </span>
            ),
            hideOnMobile: true,
          },
          { key: "total", header: "Total", align: "right", cell: (o) => <Money value={o.total} /> },
          { key: "date", header: "Placed", cell: (o) => <DateTime value={o.created_at} dateOnly />, hideOnMobile: true },
        ]}
      />
    </Panel>
  );
}

/** Staff at the counter type the customer's 6-digit code, check the order, and hand it over. */
function PickupDesk() {
  const queryClient = useQueryClient();
  const canManage = useCan("delivery", "manage");
  const [found, setFound] = useState<PickupLookup | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [code, setCode] = useState("");

  return (
    <div className="grid grid-cols-1 gap-gutter-lg lg:grid-cols-2">
      <Panel title="Check a pickup code">
        <Formik
          initialValues={{ code: "" }}
          validationSchema={Yup.object({ code: Yup.string().trim().matches(/^\d{6}$/, "Pickup codes are 6 digits").required("Enter the code") })}
          onSubmit={async (values, { setStatus }) => {
            setFound(null);
            setDone(null);
            try {
              setFound(await adminApi.lookupPickup(values.code.trim()));
              setCode(values.code.trim());
            } catch (e) {
              setStatus({ error: apiErrorMessage(e, "No order is waiting for collection with that code.") });
            }
          }}
        >
          <Form noValidate className="flex flex-col gap-gutter-md">
            <FormStatus />
            <TextField name="code" label="Customer's pickup code" inputMode="numeric" maxLength={6} autoComplete="off" className="font-mono text-headline-sm tracking-[0.3em]" />
            <SubmitButton className="self-start">Find order</SubmitButton>
          </Form>
        </Formik>
        {done && (
          <p role="status" className="mt-gutter-md rounded-sm bg-surface-container-low p-gutter-md text-body-md">
            Handed over. <Link href={`/admin/orders/${done}`} className="font-mono underline">{done}</Link> is now marked as picked up.
          </p>
        )}
      </Panel>
      {found && (
        <Panel title={<span>Order <span className="font-mono">{found.reference}</span></span>}>
          <div className="mb-gutter-md flex flex-col gap-gutter-xs text-body-md">
            <p>
              <strong>{found.customer_name}</strong> · <Money value={found.total} />
            </p>
            <p className="flex items-center gap-gutter-xs">
              {PAYMENT_LABELS[found.payment_method] ?? found.payment_method} <PaymentStatusBadge status={found.payment_status} />
            </p>
            <Link href={`/admin/orders/${found.reference}`} className="text-label-md underline">
              Open the order to check items
            </Link>
          </div>
          {canManage ? (
            <Formik
              initialValues={{ collected_by: found.customer_name, note: "", collect_cash: found.payment_status !== "paid" && found.payment_method === "cash_pickup" }}
              validationSchema={Yup.object({ collected_by: Yup.string().trim().required("Who is collecting?") })}
              onSubmit={async (values, { setStatus }) => {
                try {
                  await adminApi.collectPickup(found.reference, { code, ...values });
                  setDone(found.reference);
                  setFound(null);
                  queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
                } catch (e) {
                  setStatus({ error: apiErrorMessage(e) });
                }
              }}
            >
              <Form noValidate className="flex flex-col gap-gutter-md">
                <FormStatus />
                <TextField name="collected_by" label="Collected by" hint="Check their ID if someone else collects." />
                <TextField name="note" label="Note" placeholder="Optional" />
                {found.payment_status !== "paid" && found.payment_method === "cash_pickup" && (
                  <CheckboxField name="collect_cash" label={`I've received ${formatPrice(Number(found.total))} from the customer`} textSize="md" />
                )}
                {found.payment_status !== "paid" && found.payment_method !== "cash_pickup" && (
                  <p className="text-body-sm text-error">This order isn&apos;t paid yet. Check the payment before handing it over.</p>
                )}
                <SubmitButton className="self-start">Hand over order</SubmitButton>
              </Form>
            </Formik>
          ) : (
            <p className="text-body-sm text-on-surface-variant">You can view pickups but not hand them over.</p>
          )}
        </Panel>
      )}
    </div>
  );
}

const riderFields: FieldDef[] = [
  { name: "name", label: "Name", required: true, half: true },
  { name: "phone", label: "Phone", required: true, half: true },
  { name: "company", label: "Company", hint: "Courier company, if they're not your own rider.", half: true },
  { name: "is_active", label: "Available for new deliveries", type: "checkbox", defaultValue: true },
];

const zoneFields: FieldDef[] = [
  { name: "name", label: "Zone name", required: true, placeholder: "e.g. Accra & Tema" },
  { name: "areas", label: "Areas covered", type: "textarea", hint: "Shown to customers at checkout, e.g. East Legon, Spintex, Tema." },
  { name: "fee", label: "Delivery fee", type: "money", required: true, half: true },
  { name: "free_over", label: "Free delivery over", type: "money", hint: "Leave empty to always charge.", half: true },
  { name: "estimated_days", label: "Delivery time", placeholder: "e.g. 1–2 days", half: true },
  { name: "position", label: "Order in list", type: "number", defaultValue: 0, half: true },
  { name: "is_active", label: "Offer this zone at checkout", type: "checkbox", defaultValue: true },
];

const locationFields: FieldDef[] = [
  { name: "name", label: "Name", required: true, placeholder: "e.g. SamChael Studio, Osu" },
  { name: "address", label: "Address", required: true },
  { name: "city", label: "City", required: true, half: true },
  { name: "phone", label: "Phone", half: true },
  { name: "opening_hours", label: "Opening hours", type: "textarea", placeholder: "Mon–Sat: 10am–6pm" },
  { name: "instructions", label: "Pickup instructions", type: "textarea", hint: "Sent to the customer with their pickup code." },
  { name: "position", label: "Order in list", type: "number", defaultValue: 0, half: true },
  { name: "is_active", label: "Offer this pickup point at checkout", type: "checkbox", defaultValue: true },
];

export function DeliveryView() {
  const [tab, setTab] = useTab(TABS, "queue");
  const canManage = useCan("delivery", "manage");
  return (
    <RequireAccess module="delivery">
      <AdminPageHeader title="Delivery & Pickup" description="What's going out, what's waiting for collection, and how customers receive their orders." />
      <AdminTabs<Tab>
        label="Delivery sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "queue", label: "To deliver" },
          { value: "pickup", label: "Pickup desk" },
          { value: "riders", label: "Riders" },
          { value: "zones", label: "Delivery zones" },
          { value: "locations", label: "Pickup points" },
        ]}
      />
      {tab === "queue" && (
        <div className="flex flex-col gap-gutter-lg">
          <Queue title="Ready to send" status={["confirmed", "processing", "ready"]} fulfilment="delivery" empty="Nothing waiting to go out." />
          <Queue title="Out for delivery" status={["shipped"]} fulfilment="delivery" empty="Nothing out for delivery." />
          <Queue title="Waiting for collection" status={["ready_for_pickup"]} fulfilment="pickup" empty="No orders waiting at a pickup point." />
        </div>
      )}
      {tab === "pickup" && <PickupDesk />}
      {tab === "riders" && (
        <ResourceManager<Rider>
          queryKey={["admin", "riders"]}
          api={adminApi.riders}
          noun="rider"
          canManage={canManage}
          fields={riderFields}
          columns={[
            { key: "name", header: "Rider", cell: (r) => <span>{r.name}{r.company && <span className="block text-body-sm text-on-surface-variant">{r.company}</span>}</span> },
            { key: "phone", header: "Phone", cell: (r) => <a href={`tel:${r.phone}`} className="underline">{r.phone}</a> },
            { key: "active", header: "On delivery", align: "right", cell: (r) => <span className="tabular-nums">{r.active_deliveries}</span> },
            { key: "status", header: "Status", cell: (r) => <ActiveBadge active={r.is_active} /> },
          ]}
        />
      )}
      {tab === "zones" && (
        <ResourceManager<DeliveryZone>
          queryKey={["admin", "zones"]}
          api={adminApi.zones}
          noun="zone"
          canManage={canManage}
          fields={zoneFields}
          empty={
            <Card padding="lg" tone="low" className="text-body-md">
              No delivery zones yet. Without zones, checkout uses one flat delivery fee.
            </Card>
          }
          columns={[
            { key: "name", header: "Zone", cell: (z) => <span>{z.name}{z.areas && <span className="block max-w-md truncate text-body-sm text-on-surface-variant">{z.areas}</span>}</span> },
            { key: "fee", header: "Fee", align: "right", cell: (z) => <Money value={z.fee} /> },
            { key: "free", header: "Free over", align: "right", cell: (z) => (z.free_over ? <Money value={z.free_over} /> : "Never"), hideOnMobile: true },
            { key: "days", header: "Time", cell: (z) => z.estimated_days || "—", hideOnMobile: true },
            { key: "status", header: "Status", cell: (z) => <ActiveBadge active={z.is_active} /> },
          ]}
        />
      )}
      {tab === "locations" && (
        <ResourceManager<PickupLocation>
          queryKey={["admin", "pickup-locations"]}
          api={adminApi.pickupLocations}
          noun="pickup point"
          canManage={canManage}
          fields={locationFields}
          columns={[
            { key: "name", header: "Pickup point", cell: (l) => <span>{l.name}<span className="block text-body-sm text-on-surface-variant">{l.address}, {l.city}</span></span> },
            { key: "hours", header: "Hours", cell: (l) => <span className="whitespace-pre-line text-body-sm">{l.opening_hours || "—"}</span>, hideOnMobile: true },
            { key: "status", header: "Status", cell: (l) => (l.name.includes("(demo)") ? <Badge tone="warning">Demo: edit me</Badge> : <ActiveBadge active={l.is_active} />) },
          ]}
        />
      )}
    </RequireAccess>
  );
}
