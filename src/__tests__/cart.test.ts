import { describe, expect, it } from "vitest";
import reducer, { addToCart, applyPromo, clearPromo, removeFromCart, selectCartCount, selectCartTotals, setQuantity, type CartState } from "@/store/slices/cartSlice";
import type { Product } from "@/types";

const product = (id: string, price: number): Product => ({
  id,
  slug: `p-${id}`,
  sku: `SKU-${id}`,
  name: `Product ${id}`,
  category: "wigs",
  vertical: "wigs",
  specs: "spec",
  description: "",
  price,
  images: ["/img.jpg"],
  inStock: true,
  attributes: {},
});

const start = (): CartState => reducer(undefined, { type: "init" });
const totals = (cart: CartState) => selectCartTotals({ cart });

describe("cart", () => {
  it("merges the same product and options into one line", () => {
    let s = start();
    s = reducer(s, addToCart({ product: product("1", 50), options: { length: "20in", density: "180%" } }));
    s = reducer(s, addToCart({ product: product("1", 50), options: { density: "180%", length: "20in" }, quantity: 2 }));
    expect(s.items).toHaveLength(1);
    expect(s.items[0].quantity).toBe(3);
    expect(selectCartCount({ cart: s })).toBe(3);
  });

  it("keeps different options and bundles as separate lines", () => {
    let s = start();
    s = reducer(s, addToCart({ product: product("1", 50), options: { length: "20in" } }));
    s = reducer(s, addToCart({ product: product("1", 50), options: { length: "24in" } }));
    s = reducer(s, addToCart({ product: product("1", 50), options: { length: "20in" }, bundleId: "look-1", price: 40 }));
    expect(s.items).toHaveLength(3);
    expect(s.items[2].price).toBe(40);
  });

  it("removes a line when its quantity goes to zero", () => {
    let s = reducer(start(), addToCart({ product: product("1", 50) }));
    s = reducer(s, setQuantity({ key: s.items[0].key, quantity: 0 }));
    expect(s.items).toHaveLength(0);
    s = reducer(s, addToCart({ product: product("2", 10) }));
    s = reducer(s, removeFromCart(s.items[0].key));
    expect(s.items).toHaveLength(0);
  });

  it("charges delivery under the free threshold and adds tax", () => {
    const s = reducer(start(), addToCart({ product: product("1", 100) }));
    expect(totals(s)).toEqual({ subtotal: 100, discount: 0, shipping: 15, tax: 8, total: 123 });
  });

  it("gives free delivery from the threshold up", () => {
    const s = reducer(start(), addToCart({ product: product("1", 200) }));
    expect(totals(s).shipping).toBe(0);
  });

  it("applies a percentage code with its cap", () => {
    let s = reducer(start(), addToCart({ product: product("1", 300) }));
    s = reducer(s, applyPromo({ code: "TEN", percent: 10 }));
    expect(totals(s).discount).toBe(30);
    s = reducer(s, applyPromo({ code: "TENCAP", percent: 10, max: 20 }));
    expect(totals(s).discount).toBe(20);
  });

  it("applies a fixed-amount code but never more than the subtotal", () => {
    let s = reducer(start(), addToCart({ product: product("1", 30) }));
    s = reducer(s, applyPromo({ code: "FIFTY", amount: 50 }));
    expect(totals(s).discount).toBe(30);
    expect(totals(s).total).toBe(0);
    s = reducer(s, clearPromo());
    expect(totals(s).discount).toBe(0);
    expect(s.promoCode).toBeNull();
  });
});
