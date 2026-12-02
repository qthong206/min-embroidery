export function createAdminProductsSession({
  adminProductService,
  adminCategoryService,
  adminSizeService,
  normalizeError = (err) => ({
    message: err?.message || "Lỗi hệ thống",
    code: err?.response?.data?.code,
  }),
}) {
  let listRequestId = 0;
  let sizeRequestId = 0;

  let state = {
    products: [],
    categories: [],
    sizeOptions: [],
    sizesLoading: false,
    sizeError: null,
    loading: false,
    error: null,
    isModalOpen: false,
    isEdit: false,
    editingProduct: null,
    saving: false,
    saveError: null,
    deletingProduct: null,
    deletingId: null,
    deleteError: null,
    togglingId: null,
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

  async function loadProducts() {
    const currentRequestId = ++listRequestId;
    publish({ loading: true, error: null });
    try {
      const data = await adminProductService.getProducts();
      if (currentRequestId !== listRequestId) {
        return; // Stale request, discard
      }
      const products = Array.isArray(data) ? data : [];
      publish({
        products,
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
        error: parsed.message || "Không thể tải danh sách sản phẩm.",
      });
    }
  }

  async function loadCategories() {
    if (!adminCategoryService) return;
    try {
      const data = await adminCategoryService.getCategories();
      const categories = Array.isArray(data) ? data : [];
      publish({ categories });
    } catch {
      // Non-critical, ignore or keep existing
    }
  }

  async function loadSizeOptions(categoryId) {
    const currentRequestId = ++sizeRequestId;
    if (!categoryId || !adminSizeService) {
      publish({ sizeOptions: [], sizesLoading: false, sizeError: null });
      return;
    }
    publish({ sizeOptions: [], sizesLoading: true, sizeError: null });
    try {
      const data = await adminSizeService.getSizes(categoryId);
      if (currentRequestId !== sizeRequestId) return;
      publish({
        sizeOptions: Array.isArray(data) ? data : [],
        sizesLoading: false,
        sizeError: null,
      });
    } catch (err) {
      if (currentRequestId !== sizeRequestId) return;
      const parsed = normalizeError(err);
      publish({
        sizeOptions: [],
        sizesLoading: false,
        sizeError: parsed.message || "Không thể tải danh sách kích thước.",
      });
    }
  }

  function openCreate() {
    publish({
      isModalOpen: true,
      isEdit: false,
      editingProduct: null,
      saveError: null,
      successMessage: null,
      sizeOptions: [],
      sizeError: null,
    });
  }

  function openEdit(product) {
    publish({
      isModalOpen: true,
      isEdit: true,
      editingProduct: product,
      saveError: null,
      successMessage: null,
    });
  }

  function closeModal() {
    publish({
      isModalOpen: false,
      isEdit: false,
      editingProduct: null,
      saveError: null,
      sizeOptions: [],
      sizesLoading: false,
      sizeError: null,
    });
  }

  async function saveProduct(formData) {
    if (state.saving) return;

    const trimmedName = typeof formData?.name === "string" ? formData.name.trim() : "";
    if (!trimmedName) {
      publish({ saveError: "Tên sản phẩm không được để trống." });
      return;
    }

    const price = Number(formData?.price);
    if (isNaN(price) || price < 0) {
      publish({ saveError: "Giá sản phẩm phải lớn hơn hoặc bằng 0." });
      return;
    }

    const stock = Number(formData?.stock);
    if (isNaN(stock) || stock < 0) {
      publish({ saveError: "Số lượng tồn kho không được âm." });
      return;
    }

    const discountPercent = Number(formData?.discountPercent || 0);
    if (isNaN(discountPercent) || discountPercent < 0 || discountPercent > 100) {
      publish({ saveError: "Phần trăm giảm giá phải từ 0 đến 100." });
      return;
    }

    publish({ saving: true, saveError: null, successMessage: null });

    const payload = {
      ...formData,
      name: trimmedName,
      price,
      stock,
      discountPercent,
      sizeOptionId:
        formData?.sizeOptionId !== undefined
          ? formData.sizeOptionId
          : state.isEdit && state.editingProduct
          ? state.editingProduct.sizeOptionId
          : null,
    };

    try {
      if (state.isEdit && state.editingProduct?.id) {
        await adminProductService.updateProduct(state.editingProduct.id, payload);
      } else {
        await adminProductService.createProduct(payload);
      }

      const successMsg = state.isEdit
        ? "Cập nhật sản phẩm thành công."
        : "Tạo sản phẩm mới thành công.";

      publish({
        isModalOpen: false,
        isEdit: false,
        editingProduct: null,
        saving: false,
        saveError: null,
        successMessage: successMsg,
      });

      await loadProducts();
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        saving: false,
        saveError: parsed.message || "Có lỗi xảy ra khi lưu sản phẩm.",
      });
    }
  }

  function openDeleteConfirm(product) {
    publish({
      deletingProduct: product,
      deleteError: null,
      successMessage: null,
    });
  }

  function closeDeleteConfirm() {
    publish({
      deletingProduct: null,
      deleteError: null,
    });
  }

  async function deleteProduct(id) {
    const numId = Number(id);
    if (state.deletingId != null) return; // Prevent concurrent delete actions

    publish({
      deletingId: numId,
      deleteError: null,
      successMessage: null,
    });

    try {
      await adminProductService.deleteProduct(numId);
      publish({
        deletingProduct: null,
        deletingId: null,
        deleteError: null,
        successMessage: "Xóa sản phẩm thành công.",
      });
      await loadProducts();
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        deletingId: null,
        deleteError: parsed.message || "Không thể xóa sản phẩm này.",
      });
    }
  }

  async function toggleProductActive(product) {
    if (!product || !product.id) return;
    if (state.togglingId === product.id) return;

    publish({
      togglingId: product.id,
      deleteError: null,
      successMessage: null,
    });

    try {
      const payload = {
        ...product,
        isActive: !product.isActive,
      };
      const canonicalResponse = await adminProductService.updateProduct(product.id, payload);
      const updatedProduct = canonicalResponse || { ...product, isActive: !product.isActive };
      publish({
        togglingId: null,
        products: state.products.map((p) => (p.id === product.id ? updatedProduct : p)),
        successMessage: `Đã chuyển sản phẩm sang trạng thái ${updatedProduct.isActive ? "Hiển thị" : "Ngừng bán"}.`,
      });
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        togglingId: null,
        deleteError: parsed.message || "Không thể thay đổi trạng thái sản phẩm.",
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
    loadProducts,
    loadCategories,
    loadSizeOptions,
    openCreate,
    openEdit,
    closeModal,
    saveProduct,
    openDeleteConfirm,
    closeDeleteConfirm,
    deleteProduct,
    toggleProductActive,
    clearFeedback,
  };
}
