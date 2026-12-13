import { api, mockDelay, USE_MOCKS } from "@/lib/api";
import type { CheckoutValues } from "@/lib/validation";
import type { CartItem, Order } from "@/types";

function toLines(items: CartItem[]) {
  return items.map((i) => ({
    product_id: Number(i.productId),
    quantity: i.quantity,
    options: i.options,
    bundle_id: i.bundleId ? Number(i.bundleId) : null,
  }));
}

/** Places the order. The server recalculates every price; the bag totals are only a preview. */
export async function createOrder(values: CheckoutValues, items: CartItem[], promoCode: string | null): Promise<Order> {
  if (USE_MOCKS) {
    await mockDelay(800);
    return { reference: `SC-${Date.now().toString(36).toUpperCase()}`, status: "pending", email: values.email } as Order;
  }
  return api("/orders/", {
    method: "POST",
    body: JSON.stringify({
      email: values.email,
      phone: values.phone,
      first_name: values.firstName,
      last_name: values.lastName,
      street: values.street,
      city: values.city,
      postal_code: values.postalCode,
      payment_method: values.paymentMethod,
      promo_code: promoCode ?? "",
      items: toLines(items),
    }),
  });
}

export async function checkPromo(code: string, subtotal: number): Promise<{ code: string; percentOff: number }> {
  if (USE_MOCKS) {
    await mockDelay();
    const normalized = code.trim().toUpperCase();
    if (normalized === "WELCOME10") return { code: normalized, percentOff: 10 };
    throw new Error("That code isn't valid.");
  }
  return api("/orders/promo/", { method: "POST", body: JSON.stringify({ code, subtotal: subtotal.toFixed(2) }) });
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
