import { createContext, useContext, useMemo, useEffect, useSyncExternalStore, useCallback, useRef, useState } from "react";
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
  const [cartNoticeVersion, setCartNoticeVersion] = useState(0);
  const [cartNoticeVisible, setCartNoticeVisible] = useState(false);
  const cartNoticeTimerRef = useRef(null);
  useEffect(() => {
    if (enabled) session.activate();
    return () => {
      session.dispose();
      clearTimeout(cartNoticeTimerRef.current);
    };
  }, [enabled, session]);
  const addToCart = useCallback(async (...args) => {
    const result = await session.addToCart(...args);
    setCartNoticeVersion((version) => version + 1);
    setCartNoticeVisible(true);
    clearTimeout(cartNoticeTimerRef.current);
    cartNoticeTimerRef.current = setTimeout(() => setCartNoticeVisible(false), 2800);
    return result;
  }, [session]);
  const totalQuantity = state.cart.items?.reduce((sum, item) => sum + item.quantity, 0) || 0;
  return <CartContext.Provider value={{ ...state, totalQuantity, cartNoticeVersion, cartNoticeVisible, refreshCart: session.refreshCart,
    addToCart, updateCartItem: session.updateCartItem,
    removeCartItem: session.removeCartItem, clearCart: session.clearCart }}>{children}</CartContext.Provider>;
}
export function useCart() { return useContext(CartContext); }
