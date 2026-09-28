export function createAdminCategoriesSession({
  adminCategoryService,
  normalizeError = (err) => ({
    message: err?.message || "Lỗi hệ thống",
    code: err?.response?.data?.code,
  }),
}) {
  let listRequestId = 0;

  let state = {
    categories: [],
    loading: false,
    error: null,
    isModalOpen: false,
    isEdit: false,
    editingCategory: null,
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

  async function loadCategories() {
    const currentRequestId = ++listRequestId;
    publish({ loading: true, error: null });
    try {
      const data = await adminCategoryService.getCategories();
      if (currentRequestId !== listRequestId) {
        return; // Stale request, discard
      }
      const categories = Array.isArray(data) ? data : [];
      publish({
        categories,
        loading: false,
        error: null,
      });
    } catch (err) {
      if (currentRequestId !== listRequestId) {
        return; // Stale error, discard
      }
      const parsed = normalizeError(err);
      publish({
        loading: false,
        error: parsed.message || "Không thể tải danh sách danh mục.",
      });
    }
  }

  function openCreate() {
    publish({
      isModalOpen: true,
      isEdit: false,
      editingCategory: null,
      saveError: null,
      successMessage: null,
    });
  }

  function openEdit(category) {
    publish({
      isModalOpen: true,
      isEdit: true,
      editingCategory: category,
      saveError: null,
      successMessage: null,
    });
  }

  function closeModal() {
    publish({
      isModalOpen: false,
      isEdit: false,
      editingCategory: null,
      saveError: null,
    });
  }

  async function saveCategory(formData) {
    if (state.saving) return;

    const trimmedName = typeof formData?.name === "string" ? formData.name.trim() : "";
    if (!trimmedName) {
      publish({ saveError: "Tên danh mục không được để trống." });
      return;
    }

    if (formData?.trongLuongMacDinh === "" || formData?.trongLuongMacDinh == null) {
      publish({ saveError: "Khối lượng mặc định không được để trống." });
      return;
    }
    const defaultWeight = Number(formData.trongLuongMacDinh);
    if (!Number.isInteger(defaultWeight) || defaultWeight <= 0) {
      publish({ saveError: "Khối lượng mặc định phải là số nguyên dương." });
      return;
    }

    publish({ saving: true, saveError: null, successMessage: null });

    const payload = {
      ...formData,
      name: trimmedName,
      trongLuongMacDinh: defaultWeight,
    };

    try {
      if (state.isEdit && state.editingCategory?.id) {
        await adminCategoryService.updateCategory(state.editingCategory.id, payload);
      } else {
        await adminCategoryService.createCategory(payload);
      }

      const successMsg = state.isEdit
        ? "Cập nhật danh mục thành công."
        : "Tạo danh mục mới thành công.";

      publish({
        isModalOpen: false,
        isEdit: false,
        editingCategory: null,
        saving: false,
        saveError: null,
        successMessage: successMsg,
      });

      await loadCategories();
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        saving: false,
        saveError: parsed.message || "Có lỗi xảy ra khi lưu danh mục.",
      });
    }
  }

  async function deleteCategory(id) {
    const numId = Number(id);
    if (state.deletingId != null) return; // Prevent concurrent delete actions

    publish({
      deletingId: numId,
      deleteError: null,
      successMessage: null,
    });

    try {
      await adminCategoryService.deleteCategory(numId);
      publish({
        deletingId: null,
        deleteError: null,
        successMessage: "Xóa danh mục thành công.",
      });
      await loadCategories();
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        deletingId: null,
        deleteError: parsed.message || "Không thể xóa danh mục này.",
      });
    }
  }

  function clearFeedback() {
    publish({
      saveError: null,
      deleteError: null,
      successMessage: null,
    });
  }

  return {
    getSnapshot,
    subscribe,
    loadCategories,
    openCreate,
    openEdit,
    closeModal,
    saveCategory,
    deleteCategory,
    clearFeedback,
  };
}
