export function createAdminExpensesSession({
  adminExpenseService,
  normalizeError = (err) => ({
    message: err?.response?.data?.message || err?.message || "Lỗi hệ thống",
    code: err?.response?.data?.code,
  }),
}) {
  let listReqGen = 0;

  let state = {
    expenses: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
    filteredTotalAmount: 0,
    query: "",
    fromDate: "",
    toDate: "",
    loading: false,
    error: null,
    saving: false,
    saveError: null,
    deletingId: null,
    deleteError: null,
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

  async function loadExpenses() {
    const currentRequestId = ++listReqGen;
    publish({ loading: true, error: null });
    try {
      const data = await adminExpenseService.getExpenses({
        page: state.page,
        size: state.size,
        q: state.query,
        from: state.fromDate,
        to: state.toDate,
      });

      if (currentRequestId !== listReqGen) {
        return; // Stale request, discard
      }

      publish({
        expenses: Array.isArray(data?.content) ? data.content : [],
        page: typeof data?.page === "number" ? data.page : state.page,
        size: typeof data?.size === "number" ? data.size : state.size,
        totalElements: typeof data?.totalElements === "number" ? data.totalElements : 0,
        totalPages: typeof data?.totalPages === "number" ? data.totalPages : 0,
        first: Boolean(data?.first),
        last: Boolean(data?.last),
        filteredTotalAmount: typeof data?.filteredTotalAmount === "number" ? data.filteredTotalAmount : 0,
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
        error: parsed.message || "Không thể tải danh sách chi phí.",
      });
    }
  }

  function setQuery(q) {
    const nextQuery = typeof q === "string" ? q.trim() : "";
    publish({ query: nextQuery, page: 0 });
    return loadExpenses();
  }

  function setDateRange({ from, to }) {
    const nextFrom = typeof from === "string" ? from.trim() : "";
    const nextTo = typeof to === "string" ? to.trim() : "";
    publish({ fromDate: nextFrom, toDate: nextTo, page: 0 });
    return loadExpenses();
  }

  function setFromDate(from) {
    const nextFrom = typeof from === "string" ? from.trim() : "";
    publish({ fromDate: nextFrom, page: 0 });
    return loadExpenses();
  }

  function setToDate(to) {
    const nextTo = typeof to === "string" ? to.trim() : "";
    publish({ toDate: nextTo, page: 0 });
    return loadExpenses();
  }

  function goToPage(newPage) {
    const target = Number(newPage);
    if (isNaN(target) || target < 0) return Promise.resolve();
    if (state.totalPages > 0 && target >= state.totalPages) return Promise.resolve();
    if (target === state.page) return Promise.resolve();

    publish({ page: target });
    return loadExpenses();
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

  async function createExpense(payload) {
    if (state.saving) return false;
    publish({ saving: true, saveError: null, successMessage: null });
    try {
      const created = await adminExpenseService.createExpense(payload);
      publish({
        saving: false,
        saveError: null,
        successMessage: "Thêm khoản chi thành công.",
      });
      await loadExpenses();
      return created;
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        saving: false,
        saveError: parsed.message || "Không thể tạo khoản chi.",
      });
      return false;
    }
  }

  async function updateExpense(id, payload) {
    if (state.saving) return false;
    const numId = Number(id);
    publish({ saving: true, saveError: null, successMessage: null });
    try {
      const updated = await adminExpenseService.updateExpense(numId, payload);
      publish({
        saving: false,
        saveError: null,
        successMessage: "Cập nhật khoản chi thành công.",
      });
      await loadExpenses();
      return updated;
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        saving: false,
        saveError: parsed.message || "Không thể cập nhật khoản chi.",
      });
      return false;
    }
  }

  async function deleteExpense(id) {
    const numId = Number(id);
    if (state.deletingId === numId) return false;
    publish({ deletingId: numId, deleteError: null, successMessage: null });
    try {
      await adminExpenseService.deleteExpense(numId);
      publish({
        deletingId: null,
        deleteError: null,
        successMessage: "Xóa khoản chi thành công.",
      });
      await loadExpenses();
      return true;
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        deletingId: null,
        deleteError: parsed.message || "Không thể xóa khoản chi.",
      });
      return false;
    }
  }

  function clearSaveError() {
    publish({ saveError: null });
  }

  function clearDeleteError() {
    publish({ deleteError: null });
  }

  function clearSuccessMessage() {
    publish({ successMessage: null });
  }

  return {
    getSnapshot,
    subscribe,
    loadExpenses,
    setQuery,
    setDateRange,
    setFromDate,
    setToDate,
    goToPage,
    nextPage,
    prevPage,
    createExpense,
    updateExpense,
    deleteExpense,
    clearSaveError,
    clearDeleteError,
    clearSuccessMessage,
  };
}
