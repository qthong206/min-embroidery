import { createContext, useContext, useMemo, useEffect, useSyncExternalStore } from "react";
import api from "../services/api";
import { apiError } from "../services/apiError";
import { createCartSession } from "../services/createCartSession";
import { useAuth } from "./AuthContext";
const CartContext = createContext(null);
export function CartProvider({ children }) {
  const { status, user, sessionId } = useAuth();
  const owner = status === "authenticated" ? `${sessionId}:${user.id}` : "anonymous";
  // Replace only cart memory on identity changes; keep the page/router mounted.
  const session = useMemo(() => createCartSession({ api, normalizeError: apiError, enabled: owner !== "anonymous" }), [owner]);
  const enabled = status === "authenticated";
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  useEffect(() => {
    if (enabled) session.activate();
    return () => session.dispose();
  }, [enabled, session]);
  const totalQuantity = state.cart.items?.reduce((sum, item) => sum + item.quantity, 0) || 0;
  return <CartContext.Provider value={{ ...state, totalQuantity, refreshCart: session.refreshCart,
    addToCart: session.addToCart, updateCartItem: session.updateCartItem,
    removeCartItem: session.removeCartItem, clearCart: session.clearCart }}>{children}</CartContext.Provider>;
}
export function useCart() { return useContext(CartContext); }
