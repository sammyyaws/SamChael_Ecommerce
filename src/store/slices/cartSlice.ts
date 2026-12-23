import { createSelector, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { siteConfig } from "@/config/site";
import { cartItemKey, roundMoney } from "@/lib/utils";
import type { CartItem, Product } from "@/types";

export interface CartState {
  items: CartItem[];
  promoCode: string | null;
  promoPercent: number;
  /** Fixed discount (fixed-amount codes, or a code limited to some products, as priced by the server). */
  promoAmount?: number;
  /** Cap on a percentage discount. */
  promoMax?: number | null;
}

const initialState: CartState = { items: [], promoCode: null, promoPercent: 0, promoAmount: 0, promoMax: null };

export interface AddToCartPayload {
  product: Product;
  quantity?: number;
  options?: Record<string, string>;
  /** Override unit price, e.g. for bundles. */
  price?: number;
  /** Bundle this item was added from; kept separate from the same item bought on its own. */
  bundleId?: string;
}

const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    hydrateCart(_state, action: PayloadAction<CartState>) {
      return action.payload;
    },
    addToCart(state, action: PayloadAction<AddToCartPayload>) {
      const { product, quantity = 1, options = {}, price, bundleId } = action.payload;
      const key = (bundleId ? `bundle:${bundleId}|` : "") + cartItemKey(product.id, options);
      const existing = state.items.find((i) => i.key === key);
      if (existing) {
        existing.quantity += quantity;
        return;
      }
      state.items.push({
        key,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        image: product.images[0],
        specs: Object.values(options).join(" · ") || product.specs,
        price: price ?? product.price,
        quantity,
        options,
        ...(bundleId ? { bundleId } : {}),
      });
    },
    setQuantity(state, action: PayloadAction<{ key: string; quantity: number }>) {
      const item = state.items.find((i) => i.key === action.payload.key);
      if (!item) return;
      if (action.payload.quantity <= 0) state.items = state.items.filter((i) => i.key !== action.payload.key);
      else item.quantity = action.payload.quantity;
    },
    removeFromCart(state, action: PayloadAction<string>) {
      state.items = state.items.filter((i) => i.key !== action.payload);
    },
    applyPromo(state, action: PayloadAction<{ code: string; percent?: number; amount?: number; max?: number | null }>) {
      state.promoCode = action.payload.code;
      state.promoPercent = action.payload.percent ?? 0;
      state.promoAmount = action.payload.amount ?? 0;
      state.promoMax = action.payload.max ?? null;
    },
    clearPromo(state) {
      state.promoCode = null;
      state.promoPercent = 0;
      state.promoAmount = 0;
      state.promoMax = null;
    },
    clearCart() {
      return initialState;
    },
  },
});

export const { hydrateCart, addToCart, setQuantity, removeFromCart, applyPromo, clearPromo, clearCart } =
  cartSlice.actions;
export default cartSlice.reducer;

type WithCart = { cart: CartState };

export const selectCartItems = (s: WithCart) => s.cart.items;
export const selectCartCount = createSelector(selectCartItems, (items) =>
  items.reduce((n, i) => n + i.quantity, 0),
);
export const selectCartTotals = createSelector(
  [selectCartItems, (s: WithCart) => s.cart.promoPercent, (s: WithCart) => s.cart.promoAmount ?? 0, (s: WithCart) => s.cart.promoMax ?? null],
  (items, promoPercent, promoAmount, promoMax) => {
    const subtotal = roundMoney(items.reduce((sum, i) => sum + i.price * i.quantity, 0));
    const percentOff = roundMoney((subtotal * promoPercent) / 100);
    const discount = Math.min(subtotal, promoAmount ? promoAmount : promoMax != null ? Math.min(percentOff, promoMax) : percentOff);
    const afterDiscount = subtotal - discount;
    const shipping = afterDiscount >= siteConfig.freeShippingThreshold || afterDiscount === 0 ? 0 : 15;
    const tax = roundMoney(afterDiscount * siteConfig.taxRate);
    return { subtotal, discount, shipping, tax, total: roundMoney(afterDiscount + shipping + tax) };
  },
);
