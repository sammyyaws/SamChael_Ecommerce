import { api, mockDelay, toQueryString, USE_MOCKS } from "@/lib/api";
import type { CheckoutValues } from "@/lib/validation";
import type { CartItem, Order, PaymentResult, Quote } from "@/types";

function toLines(items: CartItem[]) {
  return items.map((i) => ({
    product_id: Number(i.productId),
    quantity: i.quantity,
    options: i.options,
    bundle_id: i.bundleId ? Number(i.bundleId) : null,
  }));
}

export interface FulfilmentChoice {
  fulfilmentMethod: "delivery" | "pickup";
  deliveryZone?: string;
  pickupLocation?: string;
}

function fulfilmentBody(f: FulfilmentChoice) {
  const id = (v?: string) => (v && v !== "none" ? Number(v) : null);
  return {
    fulfilment_method: f.fulfilmentMethod,
    delivery_zone: f.fulfilmentMethod === "delivery" ? id(f.deliveryZone) : null,
    pickup_location: f.fulfilmentMethod === "pickup" ? id(f.pickupLocation) : null,
  };
}

/** Server-priced totals for the bag (delivery fee, discount, tax). */
export async function quoteOrder(items: CartItem[], promoCode: string | null, fulfilment: FulfilmentChoice): Promise<Quote> {
  return api("/orders/quote/", {
    method: "POST",
    body: JSON.stringify({ items: toLines(items), promo_code: promoCode ?? "", ...fulfilmentBody(fulfilment) }),
  });
}

/** Places the order. The server recalculates every price; the bag totals are only a preview. */
export async function createOrder(values: CheckoutValues, items: CartItem[], promoCode: string | null): Promise<Order> {
  if (USE_MOCKS) {
    await mockDelay(800);
    return { reference: `SC-${Date.now().toString(36).toUpperCase()}`, status: "pending", email: values.email } as Order;
  }
  const pickup = values.fulfilmentMethod === "pickup";
  return api("/orders/", {
    method: "POST",
    body: JSON.stringify({
      email: values.email,
      phone: values.phone,
      first_name: values.firstName,
      last_name: values.lastName,
      street: pickup ? "" : values.street,
      city: pickup ? "" : values.city,
      postal_code: pickup ? "" : values.postalCode,
      payment_method: values.paymentMethod,
      promo_code: promoCode ?? "",
      items: toLines(items),
      ...fulfilmentBody(values),
    }),
  });
}

/** A fresh payment link for an unpaid online order. */
export async function payOrder(reference: string, email: string): Promise<{ authorizationUrl: string; reference: string }> {
  return api(`/orders/${encodeURIComponent(reference)}/pay/`, { method: "POST", body: JSON.stringify({ email }) });
}

/** Called when the shopper returns from Paystack. */
export async function verifyPayment(reference: string): Promise<PaymentResult> {
  return api(`/payments/verify/${toQueryString({ reference })}`);
}

export async function trackOrder(reference: string, email: string): Promise<Order> {
  return api(`/orders/track/${toQueryString({ reference, email })}`);
}

export interface PromoResult {
  code: string;
  discountType: "percent" | "fixed";
  percentOff: number | null;
  amountOff: number | null;
  maxDiscount: number | null;
  limited: boolean;
  summary: string;
  discount: number | null;
}

export async function checkPromo(code: string, subtotal: number, items: CartItem[] = []): Promise<PromoResult> {
  if (USE_MOCKS) {
    await mockDelay();
    const normalized = code.trim().toUpperCase();
    if (normalized === "WELCOME10")
      return { code: normalized, discountType: "percent", percentOff: 10, amountOff: null, maxDiscount: null, limited: false, summary: "10% off", discount: null };
    throw new Error("That code isn't valid.");
  }
  return api("/orders/promo/", { method: "POST", body: JSON.stringify({ code, subtotal: subtotal.toFixed(2), items: toLines(items) }) });
}

export async function getMyOrders(): Promise<Order[]> {
  if (USE_MOCKS) return [];
  return api("/orders/");
}

export async function subscribe(email: string): Promise<{ detail: string }> {
  if (USE_MOCKS) {
    await mockDelay(400);
    return { detail: "Thanks, you're on the list." };
  }
  return api("/newsletter/", { method: "POST", body: JSON.stringify({ email, source: "footer" }) });
}
