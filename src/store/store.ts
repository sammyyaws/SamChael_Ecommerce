import { combineReducers, configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/authSlice";
import cartReducer from "./slices/cartSlice";
import wishlistReducer from "./slices/wishlistSlice";

const rootReducer = combineReducers({
  auth: authReducer,
  cart: cartReducer,
  wishlist: wishlistReducer,
});

/** A new store per request on the server, one per browser tab on the client. */
export function makeStore() {
  return configureStore({ reducer: rootReducer });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore["dispatch"];

/** Slices saved to localStorage so the bag and wishlist survive reloads. */
export const PERSIST_KEY = "samchael:v1";
export function selectPersisted(state: RootState) {
  return { cart: state.cart, wishlist: state.wishlist };
}
