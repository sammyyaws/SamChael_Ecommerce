import { siteConfig } from "@/config/site";

type ClassValue = string | number | bigint | boolean | null | undefined;

/** Join class names, skipping falsy values. */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(" ");
}

const priceFormatter = new Intl.NumberFormat(siteConfig.locale, {
  style: "currency",
  currency: siteConfig.currency,
});

export function formatPrice(amount: number): string {
  return priceFormatter.format(amount);
}

export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/** Stable key for a cart line: same product with the same options merges. */
export function cartItemKey(productId: string, options: Record<string, string> = {}): string {
  const opts = Object.keys(options)
    .sort()
    .map((k) => `${k}=${options[k]}`)
    .join("&");
  return opts ? `${productId}?${opts}` : productId;
}
