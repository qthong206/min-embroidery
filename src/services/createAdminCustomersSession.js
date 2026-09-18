export function createAdminCustomersSession({
  adminCustomerService,
  normalizeError = (err) => ({
    message: err?.response?.data?.message || err?.message || "Lỗi hệ thống",
    code: err?.response?.data?.code,
  }),
}) {
  let listReqGen = 0;
  let detailReqGen = 0;

  let state = {
    customers: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
    query: "",
    statusFilter: "",
    loading: false,
    error: null,
    selectedCustomer: null,
    detailLoading: false,
    detailError: null,
    updatingId: null,
    updateError: null,
    successMessage: null,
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

  async function loadCustomers() {
    const currentRequestId = ++listReqGen;
    publish({ loading: true, error: null });
    try {
      const data = await adminCustomerService.getCustomers({
        page: state.page,
        size: state.size,
        q: state.query,
        status: state.statusFilter,
      });

      if (currentRequestId !== listReqGen) {
        return; // Stale request, discard
      }

      publish({
        customers: Array.isArray(data?.content) ? data.content : [],
        page: typeof data?.page === "number" ? data.page : state.page,
        size: typeof data?.size === "number" ? data.size : state.size,
        totalElements: typeof data?.totalElements === "number" ? data.totalElements : 0,
        totalPages: typeof data?.totalPages === "number" ? data.totalPages : 0,
        first: Boolean(data?.first),
        last: Boolean(data?.last),
        loading: false,
        error: null,
      });
    } catch (err) {
      if (currentRequestId !== listReqGen) {
        return; // Stale error, discard
      }
      const parsed = normalizeError(err);
      publish({
        loading: false,
        error: parsed.message || "Không thể tải danh sách khách hàng.",
      });
    }
  }

  function setQuery(q) {
    const nextQuery = typeof q === "string" ? q.trim() : "";
    publish({ query: nextQuery, page: 0 });
    return loadCustomers();
  }

  function setStatusFilter(status) {
    const nextStatus = typeof status === "string" ? status.trim() : "";
    publish({ statusFilter: nextStatus, page: 0 });
    return loadCustomers();
  }

  function goToPage(newPage) {
    const target = Number(newPage);
    if (isNaN(target) || target < 0) return Promise.resolve();
    if (state.totalPages > 0 && target >= state.totalPages) return Promise.resolve();
    if (target === state.page) return Promise.resolve();

    publish({ page: target });
    return loadCustomers();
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

  async function selectCustomer(customerId) {
    const currentRequestId = ++detailReqGen;
    const numId = Number(customerId);
    publish({
      detailLoading: true,
      detailError: null,
      updateError: null,
      successMessage: null,
    });
    try {
      const data = await adminCustomerService.getCustomerById(numId);
      if (currentRequestId !== detailReqGen) {
        return; // Stale detail request, discard
      }
      publish({
        selectedCustomer: data,
        detailLoading: false,
        detailError: null,
      });
    } catch (err) {
      if (currentRequestId !== detailReqGen) {
        return; // Stale detail error, discard
      }
      const parsed = normalizeError(err);
      publish({
        detailLoading: false,
        detailError: parsed.message || "Không thể tải chi tiết khách hàng.",
      });
    }
  }

  function closeDetail() {
    detailReqGen++; // Invalidate pending detail request
    publish({
      selectedCustomer: null,
      detailLoading: false,
      detailError: null,
      updateError: null,
      successMessage: null,
    });
  }

  async function updateCustomerStatus(customerId, newStatus) {
    const numId = Number(customerId);
    if (state.updatingId === numId) return; // Prevent concurrent update on same customer

    publish({
      updatingId: numId,
      updateError: null,
      successMessage: null,
    });

    try {
      const updated = await adminCustomerService.updateCustomerStatus(numId, newStatus);
      const updatedCustomers = state.customers.map((c) =>
        Number(c.id) === numId ? updated : c
      );

      let updatedDetail = state.selectedCustomer;
      if (state.selectedCustomer) {
        if (state.selectedCustomer.customer && Number(state.selectedCustomer.customer.id) === numId) {
          updatedDetail = { ...state.selectedCustomer, customer: updated };
        } else if (Number(state.selectedCustomer.id) === numId) {
          updatedDetail = updated;
        }
      }

      publish({
        customers: updatedCustomers,
        selectedCustomer: updatedDetail,
        updatingId: null,
        successMessage: "Cập nhật trạng thái thành công.",
        updateError: null,
      });
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        updatingId: null,
        updateError: parsed.message || "Không thể cập nhật trạng thái khách hàng.",
      });
    }
  }

  function clearUpdateError() {
    publish({ updateError: null });
  }

  function clearSuccessMessage() {
    publish({ successMessage: null });
  }

  return {
    getSnapshot,
    subscribe,
    loadCustomers,
    setQuery,
    setStatusFilter,
    goToPage,
    nextPage,
    prevPage,
    selectCustomer,
    closeDetail,
    updateCustomerStatus,
    clearUpdateError,
    clearSuccessMessage,
  };
}
