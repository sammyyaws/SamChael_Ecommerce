import { useSyncExternalStore } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { makeStore, type AppDispatch, type AppStore, type RootState } from "./store";

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppStore = useStore.withTypes<AppStore>();

const noopSubscribe = () => () => {};

/** False while React is hydrating this component (and on the server), true afterwards. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/** The store's starting state: what the server renders before the saved bag, wishlist and session load. */
const initialState: RootState = makeStore().getState();

/**
 * Typed useSelector that renders the starting state until this component has hydrated.
 *
 * The bag, wishlist and user are restored from the browser after load. Next.js hydrates page
 * sections at different times, so without this a section could hydrate after the bag loads and
 * render "Bag (3)" where the server sent "Bag (0)", which breaks hydration.
 */
export function useAppSelector<T>(selector: (state: RootState) => T): T {
  const hydrated = useHydrated();
  const live = useSelector(selector);
  return hydrated ? live : selector(initialState);
}
