export function createAdminOrdersSession({
  adminOrderService,
  normalizeError = (err) => ({ message: err?.message || "Lỗi hệ thống", code: err?.response?.data?.code }),
}) {
  let listRequestId = 0;
  let detailRequestId = 0;

  let state = {
    orders: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
    statusFilter: "",
    query: "",
    loading: false,
    error: null,
    selectedOrder: null,
    detailLoading: false,
    detailError: null,
    updatingOrderId: null,
    updateError: null,
    updateSuccess: null,
    confirmingPaymentId: null,
    paymentError: null,
    paymentSuccess: null,
    creatingShipmentId: null,
    refreshingShipmentId: null,
    shipmentError: null,
    shipmentSuccess: null,
    listSyncWarning: null,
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
    const currentRequestId = ++listRequestId;
    publish({ loading: true, error: null });
    try {
      const data = await adminOrderService.getOrders({
        page: state.page,
        size: state.size,
        status: state.statusFilter,
        q: state.query,
      });

      if (currentRequestId !== listRequestId) {
        return false; // Stale request, discard
      }

      publish({
        orders: Array.isArray(data?.content) ? data.content : [],
        page: typeof data?.page === "number" ? data.page : state.page,
        size: typeof data?.size === "number" ? data.size : state.size,
        totalElements: typeof data?.totalElements === "number" ? data.totalElements : 0,
        totalPages: typeof data?.totalPages === "number" ? data.totalPages : 0,
        first: Boolean(data?.first),
        last: Boolean(data?.last),
        loading: false,
        error: null,
        listSyncWarning: null,
      });
      return true;
    } catch (err) {
      if (currentRequestId !== listRequestId) {
        return false; // Stale error, discard
      }
      const parsed = normalizeError(err);
      publish({
        loading: false,
        error: parsed.message || "Không thể tải danh sách đơn hàng.",
      });
      return false;
    }
  }

  function setStatusFilter(status) {
    const nextStatus = typeof status === "string" ? status.trim() : "";
    publish({ statusFilter: nextStatus, page: 0 });
    return loadOrders();
  }

  function setQuery(q) {
    const nextQuery = typeof q === "string" ? q.trim() : "";
    publish({ query: nextQuery, page: 0 });
    return loadOrders();
  }

  function goToPage(newPage) {
    const target = Number(newPage);
    if (isNaN(target) || target < 0) return Promise.resolve();
    if (state.totalPages > 0 && target >= state.totalPages) return Promise.resolve();
    if (target === state.page) return Promise.resolve();

    publish({ page: target });
    return loadOrders();
  }

  function nextPage() {
    if (state.last || (state.totalPages > 0 && state.page + 1 >= state.totalPages)) {
      return Promise.resolve();
    }
    return goToPage(state.page + 1);
  }

  function prevPage() {
    if (state.first || state.page <= 0) {
      return Promise.resolve();
    }
    return goToPage(state.page - 1);
  }

  async function selectOrder(orderId) {
    const currentRequestId = ++detailRequestId;
    const numId = Number(orderId);
    publish({
      detailLoading: true,
      detailError: null,
      updateError: null,
      updateSuccess: null,
      paymentError: null,
      paymentSuccess: null,
      shipmentError: null,
      shipmentSuccess: null,
    });
    try {
      const data = await adminOrderService.getOrderById(numId);
      if (currentRequestId !== detailRequestId) {
        return; // Stale detail request, discard
      }
      publish({
        selectedOrder: data,
        detailLoading: false,
        detailError: null,
      });
    } catch (err) {
      if (currentRequestId !== detailRequestId) {
        return; // Stale detail error, discard
      }
      const parsed = normalizeError(err);
      publish({
        detailLoading: false,
        detailError: parsed.message || "Không thể tải chi tiết đơn hàng.",
      });
    }
  }

  function closeDetail() {
    detailRequestId++; // Invalidate pending detail request
    publish({
      selectedOrder: null,
      detailLoading: false,
      detailError: null,
      updateError: null,
      updateSuccess: null,
      paymentError: null,
      paymentSuccess: null,
      shipmentError: null,
      shipmentSuccess: null,
    });
  }

  async function updateOrderStatus(orderId, newStatus) {
    const numId = Number(orderId);
    if (state.updatingOrderId === numId) return; // Prevent concurrent calls on same order

    publish({
      updatingOrderId: numId,
      updateError: null,
      updateSuccess: null,
    });

    try {
      const updated = await adminOrderService.updateOrderStatus(numId, newStatus);
      const leavesActiveFilter = state.statusFilter
        && String(updated?.status || "").toUpperCase() !== state.statusFilter.toUpperCase();
      const updatedOrders = leavesActiveFilter
        ? state.orders.filter((o) => Number(o.id) !== numId)
        : state.orders.map((o) => Number(o.id) === numId ? updated : o);
      publish({
        orders: updatedOrders,
        totalElements: leavesActiveFilter ? Math.max(0, state.totalElements - 1) : state.totalElements,
        selectedOrder: state.selectedOrder && Number(state.selectedOrder.id) === numId ? updated : state.selectedOrder,
        updatingOrderId: null,
        updateSuccess: { id: numId, message: "Cập nhật trạng thái thành công." },
        updateError: null,
      });

      if (leavesActiveFilter) {
        const synced = await loadOrders();
        if (!synced) {
          publish({
            error: null,
            listSyncWarning: "Trạng thái đã cập nhật nhưng chưa thể đồng bộ lại danh sách. Hãy tải lại trang.",
          });
        }
      }
    } catch (err) {
      const parsed = normalizeError(err);
      const isTransitionRace = parsed?.code === "INVALID_ORDER_STATUS_TRANSITION";

      if (isTransitionRace) {
        // Race condition detected: refresh latest order detail from backend
        try {
          const fresh = await adminOrderService.getOrderById(numId);
          const freshOrders = state.orders.map((o) =>
            Number(o.id) === numId ? fresh : o
          );
          publish({
            orders: freshOrders,
            selectedOrder: state.selectedOrder && Number(state.selectedOrder.id) === numId ? fresh : state.selectedOrder,
            updatingOrderId: null,
            updateError: {
              id: numId,
              message: parsed.message || "Trạng thái đơn hàng không hợp lệ.",
              code: parsed.code,
            },
          });
          return;
        } catch {
          // If refresh fails, fall through to default error state
        }
      }

      publish({
        updatingOrderId: null,
        updateError: {
          id: numId,
          message: parsed.message || "Không thể cập nhật trạng thái đơn hàng.",
          code: parsed.code,
        },
      });
    }
  }

  async function confirmPayment(orderId) {
    const numId = Number(orderId);
    if (state.confirmingPaymentId === numId) return;

    publish({
      confirmingPaymentId: numId,
      paymentError: null,
      paymentSuccess: null,
    });

    try {
      const updated = await adminOrderService.confirmPayment(numId);
      publish({
        orders: state.orders.map((o) => Number(o.id) === numId ? updated : o),
        selectedOrder: state.selectedOrder && Number(state.selectedOrder.id) === numId
          ? updated
          : state.selectedOrder,
        confirmingPaymentId: null,
        paymentError: null,
        paymentSuccess: { id: numId, message: "Đã xác nhận thanh toán." },
      });
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        confirmingPaymentId: null,
        paymentError: {
          id: numId,
          message: parsed.message || "Không thể xác nhận thanh toán.",
          code: parsed.code,
        },
      });
    }
  }

  function applyShipmentResponse(numId, updated, successMessage) {
    publish({
      orders: state.orders.map((order) => Number(order.id) === numId ? updated : order),
      selectedOrder: state.selectedOrder && Number(state.selectedOrder.id) === numId
        ? updated
        : state.selectedOrder,
      creatingShipmentId: null,
      refreshingShipmentId: null,
      shipmentError: null,
      shipmentSuccess: { id: numId, message: successMessage },
    });
  }

  async function createShipment(orderId) {
    const numId = Number(orderId);
    if (state.creatingShipmentId === numId || state.refreshingShipmentId === numId) return;
    publish({ creatingShipmentId: numId, shipmentError: null, shipmentSuccess: null });
    try {
      const updated = await adminOrderService.createShipment(numId);
      applyShipmentResponse(numId, updated, "Đã tạo vận đơn GHTK.");
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        creatingShipmentId: null,
        shipmentError: { id: numId, message: parsed.message || "Không thể tạo vận đơn GHTK.", code: parsed.code },
      });
    }
  }

  async function refreshShipment(orderId) {
    const numId = Number(orderId);
    if (state.refreshingShipmentId === numId || state.creatingShipmentId === numId) return;
    publish({ refreshingShipmentId: numId, shipmentError: null, shipmentSuccess: null });
    try {
      const updated = await adminOrderService.refreshShipment(numId);
      applyShipmentResponse(numId, updated, "Đã làm mới trạng thái vận chuyển.");
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        refreshingShipmentId: null,
        shipmentError: { id: numId, message: parsed.message || "Không thể làm mới trạng thái vận chuyển.", code: parsed.code },
      });
    }
  }

  return {
    getSnapshot,
    subscribe,
    loadOrders,
    setStatusFilter,
    setQuery,
    goToPage,
    nextPage,
    prevPage,
    selectOrder,
    closeDetail,
    updateOrderStatus,
    confirmPayment,
    createShipment,
    refreshShipment,
  };
}
