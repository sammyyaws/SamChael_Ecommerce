import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export interface WishlistState {
  productIds: string[];
}

const initialState: WishlistState = { productIds: [] };

const wishlistSlice = createSlice({
  name: "wishlist",
  initialState,
  reducers: {
    hydrateWishlist(_state, action: PayloadAction<WishlistState>) {
      return action.payload;
    },
    toggleWishlist(state, action: PayloadAction<string>) {
      const id = action.payload;
      state.productIds = state.productIds.includes(id)
        ? state.productIds.filter((x) => x !== id)
        : [...state.productIds, id];
    },
  },
});

export const { hydrateWishlist, toggleWishlist } = wishlistSlice.actions;
export default wishlistSlice.reducer;

export const selectIsWishlisted = (id: string) => (s: { wishlist: WishlistState }) =>
  s.wishlist.productIds.includes(id);
export const selectWishlistCount = (s: { wishlist: WishlistState }) => s.wishlist.productIds.length;
