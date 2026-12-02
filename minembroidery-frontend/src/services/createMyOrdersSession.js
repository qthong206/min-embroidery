/**
 * createMyOrdersSession
 *
 * Pure state machine for My Orders page.
 * No React dependency — fully unit-testable.
 *
 * State shape:
 *   orders       : OrderResponse[]     — sorted by createdAt DESC (backend guarantees this)
 *   loading      : boolean             — initial load in flight
 *   error        : string | null       — initial load error message
 *   expandedId   : number | null       — which order's detail is expanded
 *   refreshingId : number | null       — which order's status is being refreshed
 *   refreshError : { id, message } | null — last refresh error
 *
 * OrderResponse shape (from backend):
 *   id, status, customerName, customerPhone, shippingAddress,
 *   paymentMethod, qrCodeData, shippingFee, isExpressShipping,
 *   totalAmount, createdAt, items: OrderItemResponse[]
 *
 * OrderItemResponse shape:
 *   productId, productName, productImage, price, quantity, note, subtotal
 */
export function createMyOrdersSession({
  orderService,
  normalizeError = (err) => ({ message: err?.message || "Lỗi hệ thống" }),
}) {
  let state = {
    orders: [],
    loading: false,
    error: null,
    expandedId: null,
    refreshingId: null,
    refreshError: null,
    cancelConfirmId: null,
    cancellingId: null,
    cancelError: null,
    cancelSuccess: null,
  };

  const listeners = new Set();
  const publish = (next) => {
    state = { ...state, ...next };
    listeners.forEach((fn) => fn());
  };

  function getSnapshot() {
    return state;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  async function loadOrders() {
    publish({ loading: true, error: null });
    try {
      const data = await orderService.getMyOrders();
      publish({ orders: Array.isArray(data) ? data : [], loading: false, error: null });
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        loading: false,
        error: parsed.message || "Không thể tải danh sách đơn hàng. Vui lòng thử lại.",
      });
    }
  }

  function toggleExpand(orderId) {
    const numId = orderId != null ? Number(orderId) : null;
    publish({
      expandedId: state.expandedId === numId ? null : numId,
      refreshError: null,
      cancelConfirmId: null,
      cancelError: null,
    });
  }

  async function refreshOrderStatus(orderId) {
    const numId = Number(orderId);
    if (state.refreshingId === numId) return; // Already refreshing this order

    publish({ refreshingId: numId, refreshError: null });
    try {
      const updated = await orderService.getOrderStatus(numId);
      // Only update the specific order in the list, preserve all other orders
      const updatedOrders = state.orders.map((o) =>
        Number(o.id) === numId ? updated : o
      );
      publish({
        orders: updatedOrders,
        refreshingId: null,
        refreshError: null,
      });
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        refreshingId: null,
        refreshError: {
          id: numId,
          message: parsed.message || "Không thể cập nhật trạng thái đơn hàng.",
        },
      });
    }
  }

  function promptCancelOrder(orderId) {
    const numId = orderId != null ? Number(orderId) : null;
    publish({
      cancelConfirmId: numId,
      cancelError: null,
      cancelSuccess: null,
    });
  }

  function dismissCancelPrompt() {
    publish({
      cancelConfirmId: null,
      cancelError: null,
    });
  }

  async function cancelOrder(orderId) {
    const numId = Number(orderId);
    if (state.cancellingId === numId) return; // Already cancelling this order

    publish({
      cancellingId: numId,
      cancelError: null,
      cancelSuccess: null,
    });
    try {
      const updated = await orderService.cancelOrder(numId);
      const updatedOrders = state.orders.map((o) =>
        Number(o.id) === numId ? updated : o
      );
      publish({
        orders: updatedOrders,
        cancellingId: null,
        cancelConfirmId: null,
        cancelError: null,
        cancelSuccess: {
          id: numId,
          message: "Đơn hàng đã được hủy.",
        },
      });
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        cancellingId: null,
        cancelError: {
          id: numId,
          message: parsed.message || "Không thể hủy đơn hàng.",
        },
      });
    }
  }

  return {
    getSnapshot,
    subscribe,
    loadOrders,
    toggleExpand,
    refreshOrderStatus,
    promptCancelOrder,
    dismissCancelPrompt,
    cancelOrder,
  };
}
