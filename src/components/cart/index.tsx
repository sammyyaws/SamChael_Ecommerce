"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { MdClose, MdLocalShipping } from "react-icons/md";
import { Card, QuantityStepper } from "@/components/ui";
import { AppForm, FormStatus, SubmitButton, TextField } from "@/components/forms";
import { siteConfig } from "@/config/site";
import { cn, formatPrice } from "@/lib/utils";
import { promoSchema, type PromoValues } from "@/lib/validation";
import { apiErrorMessage } from "@/lib/api";
import { checkPromo } from "@/services/orders";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { applyPromo, clearPromo, removeFromCart, setQuantity } from "@/store/slices/cartSlice";
import type { CartItem } from "@/types";

/* ---------- CartLineItem ---------- */
export function CartLineItem({ item, editable = true }: { item: CartItem; editable?: boolean }) {
  const dispatch = useAppDispatch();
  return (
    <div className="flex gap-gutter-md border-b border-outline-variant pb-gutter-md">
      <Link href={`/products/${item.slug}`} className="relative h-24 w-20 shrink-0 overflow-hidden rounded-sm border border-outline-variant">
        <Image src={item.image} alt={item.name} fill sizes="80px" className="object-cover" />
      </Link>
      <div className="flex flex-1 flex-col justify-between">
        <div className="flex items-start justify-between gap-gutter-sm">
          <div>
            <h3 className="text-title-md">{item.name}</h3>
            <p className="font-mono text-mono-sm text-on-surface-variant">{item.specs}</p>
          </div>
          {editable && (
            <button
              type="button"
              aria-label={`Remove ${item.name}`}
              onClick={() => dispatch(removeFromCart(item.key))}
              className="text-on-surface-variant hover:text-error cursor-pointer"
            >
              <MdClose aria-hidden />
            </button>
          )}
        </div>
        <div className="mt-gutter-xs flex items-center justify-between">
          {editable ? (
            <QuantityStepper value={item.quantity} min={1} onChange={(q) => dispatch(setQuantity({ key: item.key, quantity: q }))} />
          ) : (
            <span className="font-mono text-mono-sm">Qty {item.quantity}</span>
          )}
          <span className="font-mono text-mono-md tabular-nums">{formatPrice(item.price * item.quantity)}</span>
        </div>
      </div>
    </div>
  );
}

/* ---------- FreeShippingProgress ---------- */
export function FreeShippingProgress({ subtotal, threshold = siteConfig.freeShippingThreshold }: { subtotal: number; threshold?: number | null }) {
  if (!threshold) return null;
  const pct = Math.min(100, (subtotal / threshold) * 100);
  const unlocked = subtotal >= threshold;
  return (
    <Card tone="low" padding="md" className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-gutter-sm">
        <MdLocalShipping className={cn("text-title-lg", unlocked ? "text-success" : "text-secondary")} aria-hidden />
        <p className="text-body-md">
          {unlocked ? (
            <>
              You’ve unlocked <strong className="font-semibold">Free delivery</strong> (orders over{" "}
              {formatPrice(threshold)}).
            </>
          ) : (
            <>
              Add <strong className="font-semibold">{formatPrice(threshold - subtotal)}</strong> more for free delivery.
            </>
          )}
        </p>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest sm:w-64"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label="Progress to free shipping"
      >
        <div className={cn("h-full", unlocked ? "bg-success" : "bg-secondary")} style={{ width: `${pct}%` }} />
      </div>
    </Card>
  );
}

/* ---------- PromoCodeForm ---------- */
// Codes are checked by the API (mock mode accepts WELCOME10). The server checks again when the order is placed.
export function PromoCodeForm() {
  const dispatch = useAppDispatch();
  const applied = useAppSelector((s) => s.cart.promoCode);
  const items = useAppSelector((s) => s.cart.items);
  const subtotal = items.reduce((n, i) => n + i.price * i.quantity, 0);
  if (applied) {
    return (
      <div className="flex items-center justify-between text-body-sm">
        <span>
          Code <strong className="font-mono">{applied}</strong> applied
        </span>
        <button type="button" className="text-secondary underline cursor-pointer" onClick={() => dispatch(clearPromo())}>
          Remove
        </button>
      </div>
    );
  }
  return (
    <AppForm<PromoValues>
      initialValues={{ code: "" }}
      validationSchema={promoSchema}
      onSubmit={async ({ code }, { setStatus }) => {
        setStatus(undefined);
        try {
          const promo = await checkPromo(code, subtotal, items);
          // Codes limited to some products, or fixed amounts, are stored as the amount the server worked out.
          if (promo.discountType === "fixed" || promo.limited) dispatch(applyPromo({ code: promo.code, amount: promo.discount ?? promo.amountOff ?? 0 }));
          else dispatch(applyPromo({ code: promo.code, percent: promo.percentOff ?? 0, max: promo.maxDiscount }));
        } catch (e) {
          setStatus({ error: e instanceof Error && !("status" in e) ? e.message : apiErrorMessage(e, "That code isn't valid.") });
        }
      }}
      className="gap-gutter-xs"
    >
      <div className="flex items-start gap-gutter-xs">
        <TextField name="code" placeholder="Promo or gift card code" aria-label="Promo code" tone="low" wrapperClassName="flex-1" />
        <SubmitButton variant="secondary">Apply</SubmitButton>
      </div>
      <FormStatus />
    </AppForm>
  );
}

/* ---------- OrderSummary ---------- */
export interface OrderSummaryProps {
  items: CartItem[];
  totals: { subtotal: number; discount: number; shipping: number; tax: number; total: number };
  editable?: boolean;
  /** Slots: promo form, submit button, footnote. */
  children?: ReactNode;
  title?: string;
  className?: string;
  /** Label for the delivery line, e.g. "Delivery (Kumasi)" or "Store pickup". */
  shippingLabel?: string;
  taxLabel?: string;
  /** Shown while the server works out the totals. */
  updating?: boolean;
}

function Row({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={cn("flex justify-between text-body-md text-on-surface-variant", className)}>
      <span>{label}</span>
      <span className="font-mono tabular-nums">{value}</span>
    </div>
  );
}

export function OrderSummary({
  items,
  totals,
  editable = true,
  children,
  title = "Order Summary",
  className,
  shippingLabel = "Delivery",
  taxLabel = "Tax",
  updating,
}: OrderSummaryProps) {
  const count = items.reduce((n, i) => n + i.quantity, 0);
  return (
    <Card as="aside" padding="xl" className={cn("flex flex-col gap-gutter-lg", className)}>
      <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
        <h2 className="font-display text-headline-md">{title}</h2>
        <span className="font-mono text-mono-sm tabular-nums text-on-surface-variant">
          {count} {count === 1 ? "Item" : "Items"}
        </span>
      </div>

      <div className="flex flex-col gap-gutter-md">
        {items.length ? (
          items.map((i) => <CartLineItem key={i.key} item={i} editable={editable} />)
        ) : (
          <p className="text-body-md text-on-surface-variant">
            Your bag is empty. <Link href="/" className="text-primary underline">Continue shopping</Link>
          </p>
        )}
      </div>

      {editable && items.length > 0 && <PromoCodeForm />}

      <div className="flex flex-col gap-gutter-xs border-t border-outline-variant pt-gutter-sm">
        <Row label="Subtotal" value={formatPrice(totals.subtotal)} />
        {totals.discount > 0 && <Row label="Discount" value={`−${formatPrice(totals.discount)}`} className="text-success" />}
        <Row label={shippingLabel} value={totals.shipping === 0 ? <span className="text-success">Free</span> : formatPrice(totals.shipping)} />
        <Row label={taxLabel} value={formatPrice(totals.tax)} />
        <div className="mt-gutter-xs flex justify-between border-t border-outline-variant pt-gutter-sm">
          <span className="font-display text-headline-sm">Total</span>
          <span className={cn("font-mono text-headline-sm tabular-nums transition-opacity", updating && "opacity-50")} aria-busy={updating}>
            {formatPrice(totals.total)}
          </span>
        </div>
      </div>

      {children}
    </Card>
  );
}
