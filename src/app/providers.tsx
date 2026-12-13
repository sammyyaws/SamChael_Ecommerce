"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import { getMe } from "@/services/auth";
import { setUser } from "@/store/slices/authSlice";
import { hydrateCart } from "@/store/slices/cartSlice";
import { hydrateWishlist } from "@/store/slices/wishlistSlice";
import { makeStore, PERSIST_KEY, selectPersisted, type AppStore } from "@/store/store";

export function Providers({ children }: { children: ReactNode }) {
  const [store] = useState<AppStore>(makeStore);

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } },
      }),
  );

  // Restore the signed-in user from the session cookie.
  useEffect(() => {
    getMe().then((user) => user && store.dispatch(setUser(user)));
  }, [store]);

  // Restore the bag and wishlist after mount (avoids hydration mismatches), then keep them saved.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(PERSIST_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.cart) store.dispatch(hydrateCart(parsed.cart));
        if (parsed.wishlist) store.dispatch(hydrateWishlist(parsed.wishlist));
      }
    } catch {
      /* ignore corrupt storage */
    }
    return store.subscribe(() => {
      try {
        localStorage.setItem(PERSIST_KEY, JSON.stringify(selectPersisted(store.getState())));
      } catch {
        /* storage full or unavailable */
      }
    });
  }, [store]);

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </Provider>
  );
}
