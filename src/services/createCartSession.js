const empty = () => ({ cart: { items: [], totalAmount: 0 }, error: null });
export function createCartSession({ api, normalizeError, enabled = true }) {
  let state = empty(), active = false, generation = 0, request = 0;
  const listeners = new Set();
  const publish = next => { state = next; listeners.forEach(fn => fn()); };
  async function refreshCart() {
    if (!active) return;
    const epoch = generation, id = ++request;
    try {
      const response = await api.get("/cart");
      if (active && epoch === generation && id === request) publish({ cart: response.data, error: null });
    } catch (error) {
      if (active && epoch === generation && id === request) publish({ ...empty(), error: normalizeError(error) });
    }
  }
  async function mutate(operation) {
    if (!active) throw new Error("NOT_LOGGED_IN");
    const epoch = generation;
    await operation();
    if (active && epoch === generation) await refreshCart();
  }
  return {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    getSnapshot() { return state; },
    activate() { if (!enabled) return Promise.resolve(); active = true; generation++; return refreshCart(); },
    dispose() { active = false; generation++; request++; state = empty(); },
    refreshCart,
    addToCart: (productId, quantity = 1) => mutate(() => api.post("/cart/items", { productId, quantity })),
    // Preserve the existing Cart PUT contract; fixing it is outside Step 8B.
    updateCartItem: (itemId, quantity) => mutate(() => api.put(`/cart/items/${itemId}`, { quantity })),
    removeCartItem: itemId => mutate(() => api.delete(`/cart/items/${itemId}`)),
    clearCart: () => mutate(() => api.delete("/cart")),
  };
}
