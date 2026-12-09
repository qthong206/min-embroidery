import { createContext, useContext, useMemo, useEffect, useSyncExternalStore, useCallback, useState } from "react";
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
  const [cartNoticeItem, setCartNoticeItem] = useState(null);
  const dismissCartNotice = useCallback(() => setCartNoticeVisible(false), []);
  useEffect(() => {
    if (enabled) session.activate();
    return () => {
      session.dispose();
    };
  }, [enabled, session]);
  const addToCart = useCallback(async (...args) => {
    const result = await session.addToCart(...args);
    const item = session.getSnapshot().cart.items?.find((entry) => entry.productId === args[0]);
    setCartNoticeItem(item ? { ...item, quantity: args[1] ?? 1, owner } : { owner });
    setCartNoticeVersion((version) => version + 1);
    setCartNoticeVisible(true);
    return result;
  }, [session, owner]);
  const totalQuantity = state.cart.items?.reduce((sum, item) => sum + item.quantity, 0) || 0;
  return <CartContext.Provider value={{ ...state, totalQuantity, cartNoticeVersion, cartNoticeVisible: cartNoticeVisible && cartNoticeItem?.owner === owner, cartNoticeItem, dismissCartNotice, refreshCart: session.refreshCart,
    addToCart, updateCartItem: session.updateCartItem,
    removeCartItem: session.removeCartItem, clearCart: session.clearCart }}>{children}</CartContext.Provider>;
}
export function useCart() { return useContext(CartContext); }
