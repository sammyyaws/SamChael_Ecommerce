"use client";

import { useMutation } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { MdCheckCircle, MdRadioButtonUnchecked } from "react-icons/md";
import { AppForm, FormStatus, SubmitButton, TextField } from "@/components/forms";
import { Badge, Button, Card, Container, SectionHeader } from "@/components/ui";
import { apiErrorMessage } from "@/lib/api";
import { cn, formatPrice } from "@/lib/utils";
import { trackSchema, type TrackValues } from "@/lib/validation";
import { payOrder, trackOrder } from "@/services/orders";
import type { Order } from "@/types";

const DELIVERY_STEPS = [
  ["pending", "Order placed"],
  ["confirmed", "Confirmed"],
  ["processing", "Being prepared"],
  ["shipped", "On its way"],
  ["delivered", "Delivered"],
] as const;
const PICKUP_STEPS = [
  ["pending", "Order placed"],
  ["confirmed", "Confirmed"],
  ["processing", "Being prepared"],
  ["ready_for_pickup", "Ready to collect"],
  ["picked_up", "Collected"],
] as const;
const RANK: Record<string, number> = { pending: 0, confirmed: 1, processing: 2, ready: 2, shipped: 3, ready_for_pickup: 3, delivered: 4, picked_up: 4 };

function Progress({ order }: { order: Order }) {
  const steps = order.fulfilment === "pickup" ? PICKUP_STEPS : DELIVERY_STEPS;
  const ended = ["cancelled", "returned", "refunded"].includes(order.status);
  const at = (status: string) => order.timeline?.find((t) => t.status === status)?.at;
  if (ended) {
    return (
      <Card tone="low" padding="lg">
        <p className="text-title-md">This order is {order.statusLabel.toLowerCase()}.</p>
        <p className="text-body-sm text-on-surface-variant">Questions? Contact us with your order reference.</p>
      </Card>
    );
  }
  const current = RANK[order.status] ?? 0;
  return (
    <ol className="flex flex-col gap-gutter-md">
      {steps.map(([status, label], i) => {
        const done = i <= current;
        const when = at(status) ?? (i === current ? undefined : undefined);
        return (
          <li key={status} className="flex items-start gap-gutter-sm">
            {done ? <MdCheckCircle aria-hidden className="mt-0.5 text-[22px] text-success" /> : <MdRadioButtonUnchecked aria-hidden className="mt-0.5 text-[22px] text-outline" />}
            <div>
              <p className={cn("text-title-md", !done && "text-on-surface-variant")}>{label}</p>
              {when && <p className="text-body-sm text-on-surface-variant">{new Date(when).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function OrderTracking({ order, email }: { order: Order; email: string }) {
  const pay = useMutation({
    mutationFn: () => payOrder(order.reference, email),
    onSuccess: ({ authorizationUrl }) => window.location.assign(authorizationUrl),
  });
  const unpaidOnline = (order.paymentMethod === "card" || order.paymentMethod === "momo") && !["paid", "refunded", "partially_refunded"].includes(order.paymentStatus) && order.status === "pending";
  return (
    <div className="grid grid-cols-1 gap-gutter-lg lg:grid-cols-3">
      <Card padding="xl" className="flex flex-col gap-gutter-lg lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <h2 className="font-mono text-headline-sm">{order.reference}</h2>
          <Badge tone="secondary">{order.statusLabel}</Badge>
        </div>
        {order.pickupCode && (
          <div className="rounded-md border border-secondary bg-surface-container-low p-gutter-lg text-center">
            <p className="text-label-md text-on-surface-variant">Your pickup code</p>
            <p className="font-mono text-[36px] tracking-[0.3em]">{order.pickupCode}</p>
            <p className="text-body-sm text-on-surface-variant">Show this when you collect at {order.pickupLocation?.name}.</p>
          </div>
        )}
        <Progress order={order} />
        {order.trackingUrl && (
          <Button href={order.trackingUrl} variant="outline" className="self-start">
            Track the delivery{order.trackingNumber ? ` (${order.trackingNumber})` : ""}
          </Button>
        )}
      </Card>
      <Card padding="xl" className="flex flex-col gap-gutter-md">
        <div>
          <p className="text-label-md text-on-surface-variant">{order.fulfilment === "pickup" ? "Collect from" : "Delivery"}</p>
          {order.fulfilment === "pickup" ? (
            <p className="text-body-md">
              {order.pickupLocation?.name}
              <br />
              {order.pickupLocation?.address}
              {order.pickupLocation?.openingHours && <span className="block text-body-sm text-on-surface-variant">{order.pickupLocation.openingHours}</span>}
            </p>
          ) : (
            <p className="text-body-md">{order.deliveryZone ?? "Home delivery"}</p>
          )}
        </div>
        <div>
          <p className="text-label-md text-on-surface-variant">Payment</p>
          <p className="text-body-md">
            {order.paymentMethodLabel} · {order.paymentStatusLabel}
          </p>
        </div>
        <ul className="flex flex-col gap-1 border-t border-outline-variant pt-gutter-sm text-body-sm">
          {order.items?.map((i, n) => (
            <li key={n} className="flex justify-between gap-gutter-sm">
              <span>
                {i.quantity} × {i.name}
              </span>
              <span className="font-mono">{formatPrice(i.lineTotal)}</span>
            </li>
          ))}
          <li className="mt-1 flex justify-between border-t border-outline-variant pt-1 text-title-md">
            <span>Total</span>
            <span className="font-mono">{formatPrice(order.total)}</span>
          </li>
        </ul>
        {unpaidOnline && (
          <>
            <Button onClick={() => pay.mutate()} loading={pay.isPending} fullWidth>
              Pay {formatPrice(order.total)}
            </Button>
            {pay.error && <p className="text-body-sm text-error">{apiErrorMessage(pay.error)}</p>}
          </>
        )}
      </Card>
    </div>
  );
}

export function TrackView() {
  const params = useSearchParams();
  const lookup = useMutation({ mutationFn: (v: TrackValues) => trackOrder(v.reference.trim().toUpperCase(), v.email.trim()) });
  const reference = params.get("reference") ?? "";
  const email = params.get("email") ?? "";
  const initial = useMemo(() => ({ reference, email }), [reference, email]);
  const auto = useRef(false);
  useEffect(() => {
    if (!auto.current && initial.reference && initial.email) {
      auto.current = true;
      lookup.mutate(initial);
    }
  }, [initial, lookup]);

  return (
    <Container className="flex flex-col gap-gutter-xl py-section">
      <SectionHeader as="h1" eyebrow="Order Status" title="Track Your Order" description="Enter the reference from your confirmation email and the email you ordered with." />
      <Card padding="xl" className="max-w-xl">
        <AppForm<TrackValues>
          initialValues={initial}
          validationSchema={trackSchema}
          onSubmit={async (v, { setStatus }) => {
            setStatus(undefined);
            try {
              await lookup.mutateAsync(v);
            } catch (e) {
              setStatus({ error: apiErrorMessage(e, "We couldn't find an order with those details.") });
            }
          }}
        >
          <FormStatus />
          <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <TextField name="reference" label="Order reference" placeholder="SC-XXXXXXXX" mono autoCapitalize="characters" />
            <TextField name="email" type="email" label="Email address" autoComplete="email" />
          </div>
          <SubmitButton className="self-start">Track order</SubmitButton>
        </AppForm>
      </Card>
      {lookup.data && <OrderTracking order={lookup.data} email={lookup.variables?.email ?? initial.email} />}
    </Container>
  );
}
