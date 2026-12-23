"use client";

/** Order detail panels for delivery, pickup and payments. */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Formik } from "formik";
import { useState } from "react";
import * as Yup from "yup";
import { FormStatus, SelectField, SubmitButton, TextField } from "@/components/forms";
import { Badge, Button } from "@/components/ui";
import { useCan } from "@/hooks/useAdmin";
import { apiErrorMessage } from "@/lib/api";
import { adminApi } from "@/services/admin";
import type { BadgeTone } from "@/types";
import type { AdminOrderDetail, PaymentMethod, PaymentStatus } from "@/types/admin";
import { DateTime, DefinitionList, Modal, Money } from "./ui";

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  card: "Card",
  momo: "Mobile Money",
  cash_delivery: "Cash on delivery",
  cash_pickup: "Pay at pickup",
  bnpl: "Pay in 4",
};

const PAYMENT_TONES: Record<PaymentStatus, BadgeTone> = {
  unpaid: "muted",
  pending: "warning",
  paid: "success",
  failed: "danger",
  partially_refunded: "warning",
  refunded: "neutral",
};

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  partially_refunded: "Partly refunded",
  refunded: "Refunded",
};

export function PaymentStatusBadge({ status, label }: { status: PaymentStatus; label?: string }) {
  return <Badge tone={PAYMENT_TONES[status] ?? "muted"}>{label ?? PAYMENT_STATUS_LABELS[status] ?? status}</Badge>;
}

function useSetOrder(reference: string) {
  const queryClient = useQueryClient();
  return (order: AdminOrderDetail) => {
    queryClient.setQueryData(["admin", "order", reference], order);
    queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
    queryClient.invalidateQueries({ queryKey: ["admin", "payments"] });
  };
}

/* ---------- Payment ---------- */
export function PaymentPanelBody({ order }: { order: AdminOrderDetail }) {
  const canManage = useCan("payments", "manage");
  const setOrder = useSetOrder(order.reference);
  const [dialog, setDialog] = useState<"record" | "refund" | null>(null);
  const paid = Number(order.total) - Number(order.amount_refunded);
  const offline = order.payment_method === "cash_delivery" || order.payment_method === "cash_pickup";
  const canRecord = canManage && order.payment_status !== "paid" && !["refunded", "partially_refunded"].includes(order.payment_status) && order.status !== "cancelled";
  const canRefund = canManage && (order.payment_status === "paid" || order.payment_status === "partially_refunded");

  return (
    <div className="flex flex-col gap-gutter-md">
      <DefinitionList
        items={[
          { label: "Method", value: order.payment_method_label || PAYMENT_LABELS[order.payment_method] },
          { label: "Status", value: <PaymentStatusBadge status={order.payment_status} label={order.payment_status_label} /> },
          ...(order.paid_at ? [{ label: "Paid", value: <DateTime value={order.paid_at} /> }] : []),
          ...(Number(order.amount_refunded) > 0 ? [{ label: "Refunded", value: <Money value={order.amount_refunded} /> }] : []),
        ]}
      />
      {order.payments.length > 0 && (
        <ul className="flex flex-col divide-y divide-outline-variant rounded-sm border border-outline-variant">
          {order.payments.map((p) => (
            <li key={p.reference} className="flex flex-col gap-0.5 px-gutter-sm py-gutter-xs text-body-sm">
              <span className="flex items-center justify-between gap-gutter-sm">
                <span className="font-medium">
                  {p.kind === "refund" ? "Refund" : "Payment"} · {p.provider}
                  {p.channel ? ` (${p.channel})` : ""}
                </span>
                <Money value={p.kind === "refund" ? -Number(p.amount) : p.amount} className="tabular-nums" />
              </span>
              <span className="flex flex-wrap items-center gap-gutter-xs text-on-surface-variant">
                <Badge tone={p.status === "success" ? "success" : p.status === "failed" ? "danger" : "muted"}>{p.status_label}</Badge>
                <DateTime value={p.created_at} />
                {p.recorded_by && <span>· {p.recorded_by}</span>}
              </span>
              {p.message && <span className="text-on-surface-variant">{p.message}</span>}
            </li>
          ))}
        </ul>
      )}
      {(canRecord || canRefund) && (
        <div className="flex flex-wrap gap-gutter-sm">
          {canRecord && (
            <Button size="sm" variant={offline ? "primary" : "outline"} onClick={() => setDialog("record")}>
              Record payment
            </Button>
          )}
          {canRefund && (
            <Button size="sm" variant="outline" onClick={() => setDialog("refund")}>
              Refund
            </Button>
          )}
        </div>
      )}

      <Modal open={dialog === "record"} onClose={() => setDialog(null)} title="Record a payment">
        <Formik
          initialValues={{ method: "cash" as "cash" | "bank", note: "" }}
          onSubmit={async (values, { setStatus }) => {
            try {
              setOrder(await adminApi.recordPayment(order.reference, values));
              setDialog(null);
            } catch (e) {
              setStatus({ error: apiErrorMessage(e) });
            }
          }}
        >
          <Form className="flex flex-col gap-gutter-md">
            <FormStatus />
            <p className="text-body-md">
              Marks <Money value={order.total} /> as received for {order.reference}.
            </p>
            <SelectField
              name="method"
              label="Received by"
              options={[
                { value: "cash", label: "Cash" },
                { value: "bank", label: "Bank transfer / other" },
              ]}
            />
            <TextField name="note" label="Note" placeholder="e.g. Rider handed over cash" />
            <SubmitButton className="self-start">Mark as paid</SubmitButton>
          </Form>
        </Formik>
      </Modal>

      <Modal open={dialog === "refund"} onClose={() => setDialog(null)} title="Refund this order">
        <Formik
          initialValues={{ amount: "", note: "" }}
          validationSchema={Yup.object({
            amount: Yup.number()
              .typeError("Enter an amount")
              .positive("Enter more than 0")
              .max(paid, "That's more than was paid")
              .transform((v, raw) => (raw === "" ? undefined : v))
              .optional(),
            note: Yup.string().trim().required("Add a reason for the refund"),
          })}
          onSubmit={async (values, { setStatus }) => {
            try {
              setOrder(await adminApi.refundOrder(order.reference, { amount: values.amount || null, note: values.note }));
              setDialog(null);
            } catch (e) {
              setStatus({ error: apiErrorMessage(e) });
            }
          }}
        >
          <Form noValidate className="flex flex-col gap-gutter-md">
            <FormStatus />
            <p className="text-body-md">
              {order.payment_method === "card" || order.payment_method === "momo"
                ? "The money goes back to the customer's card or Mobile Money wallet through Paystack."
                : "Record a refund you paid back yourself (cash or transfer)."}
            </p>
            <TextField name="amount" label="Amount" type="number" step="0.01" min={0} hint={`Leave empty to refund everything left (${paid.toFixed(2)}).`} />
            <TextField name="note" label="Reason" />
            <SubmitButton className="self-start">Refund</SubmitButton>
          </Form>
        </Formik>
      </Modal>
    </div>
  );
}

/* ---------- Delivery ---------- */
export function DeliveryPanelBody({ order }: { order: AdminOrderDetail }) {
  const canDelivery = useCan("delivery", "manage");
  const canOrders = useCan("orders", "manage");
  const canManage = canDelivery || canOrders;
  const setOrder = useSetOrder(order.reference);
  const riders = useQuery({ queryKey: ["admin", "riders"], queryFn: adminApi.riders.list, enabled: canManage });
  const [failing, setFailing] = useState(false);
  const closed = ["delivered", "cancelled", "returned", "refunded"].includes(order.status);

  return (
    <div className="flex flex-col gap-gutter-md">
      <DefinitionList
        items={[
          { label: "Address", value: [order.street, order.city, order.postal_code].filter(Boolean).join(", ") || "Not given" },
          { label: "Zone", value: order.delivery_zone_name || "None" },
          { label: "Rider", value: order.rider_name || "Not assigned" },
          ...(order.tracking_number
            ? [
                {
                  label: "Tracking",
                  value: order.tracking_url ? (
                    <a href={order.tracking_url} target="_blank" rel="noreferrer" className="underline">
                      {order.tracking_number}
                    </a>
                  ) : (
                    order.tracking_number
                  ),
                },
              ]
            : []),
          ...(order.failed_deliveries ? [{ label: "Failed attempts", value: String(order.failed_deliveries) }] : []),
          ...(order.delivered_at
            ? [{ label: "Delivered", value: <span><DateTime value={order.delivered_at} />{order.received_by ? ` · received by ${order.received_by}` : ""}</span> }]
            : []),
        ]}
      />
      {canManage && !closed && (
        <Formik
          enableReinitialize
          initialValues={{ rider: order.rider ? String(order.rider) : "", tracking_number: order.tracking_number, tracking_url: order.tracking_url }}
          validationSchema={Yup.object({ tracking_url: Yup.string().url("Enter a full link starting with https://") })}
          onSubmit={async (values, { setStatus }) => {
            try {
              setOrder(await adminApi.updateDelivery(order.reference, { ...values, rider: values.rider ? Number(values.rider) : null }));
              setStatus({ success: "Delivery details saved." });
            } catch (e) {
              setStatus({ error: apiErrorMessage(e) });
            }
          }}
        >
          <Form noValidate className="flex flex-col gap-gutter-sm border-t border-outline-variant pt-gutter-md">
            <FormStatus />
            <SelectField
              name="rider"
              label="Rider"
              placeholder="Not assigned"
              options={(riders.data ?? []).filter((r) => r.is_active || r.id === order.rider).map((r) => ({ value: String(r.id), label: r.company ? `${r.name} (${r.company})` : r.name }))}
            />
            <TextField name="tracking_number" label="Tracking number" placeholder="Courier tracking, if any" />
            <TextField name="tracking_url" label="Tracking link" type="url" />
            <div className="flex flex-wrap gap-gutter-sm">
              <SubmitButton size="sm">Save delivery</SubmitButton>
              {order.status === "shipped" && (
                <Button size="sm" variant="ghost" onClick={() => setFailing(true)}>
                  Log failed attempt
                </Button>
              )}
            </div>
          </Form>
        </Formik>
      )}
      <Modal open={failing} onClose={() => setFailing(false)} title="Failed delivery attempt">
        <Formik
          initialValues={{ note: "" }}
          validationSchema={Yup.object({ note: Yup.string().trim().required("Say what happened") })}
          onSubmit={async (values, { setStatus }) => {
            try {
              setOrder(await adminApi.failedDelivery(order.reference, values.note));
              setFailing(false);
            } catch (e) {
              setStatus({ error: apiErrorMessage(e) });
            }
          }}
        >
          <Form noValidate className="flex flex-col gap-gutter-md">
            <FormStatus />
            <TextField name="note" label="What happened?" placeholder="e.g. Customer not reachable, gate locked" />
            <SubmitButton className="self-start">Log attempt</SubmitButton>
          </Form>
        </Formik>
      </Modal>
    </div>
  );
}

/* ---------- Pickup ---------- */
export function PickupPanelBody({ order }: { order: AdminOrderDetail }) {
  return (
    <DefinitionList
      items={[
        { label: "Location", value: order.pickup_location_name || "Not chosen" },
        {
          label: "Pickup code",
          value: order.pickup_code ? <span className="font-mono text-title-md tracking-widest">{order.pickup_code}</span> : "Sent when the order is ready for pickup",
        },
        ...(order.collected_at
          ? [
              { label: "Collected", value: <DateTime value={order.collected_at} /> },
              { label: "Collected by", value: order.collected_by || "Customer" },
              ...(order.handed_over_by_email ? [{ label: "Handed over by", value: order.handed_over_by_email }] : []),
            ]
          : []),
      ]}
    />
  );
}
