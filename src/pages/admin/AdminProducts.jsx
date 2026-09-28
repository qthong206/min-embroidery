import { useState, useEffect, useRef, useMemo } from "react";
import { adminProductApi } from "../../services/adminProductApi.js";
import { adminCategoryApi } from "../../services/adminCategoryApi.js";
import { adminSizeApi } from "../../services/adminSizeApi.js";
import { apiError } from "../../services/apiError.js";
import { createAdminProductsSession } from "../../services/createAdminProductsSession.js";
import { AlertCircleIcon, CheckIcon, CloseIcon, ProductIcon } from "../../components/CustomerIcon.jsx";
import AdminModal, { AdminModalCloseButton } from "../../components/AdminModal.jsx";
import { Link } from "react-router-dom";

const inputCls =
  "w-full bg-[#E9E4DB] rounded-xl px-4 py-2.5 text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)]";

function ChevronDownIcon() {
  return (
    <svg
      className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none w-4 h-4 text-[#849CA9]"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
    </svg>
  );
}

function InputField({ label, hint, children }) {
  return (
    <div>
      <label className="block text-[10px] font-bold uppercase tracking-[0.15em] text-[#A39B8F] mb-1.5">
        {label}
      </label>
      {children}
      {hint && <p className="text-[10px] text-[#A39B8F] mt-1 pl-1">{hint}</p>}
    </div>
  );
}

const emptyForm = {
  name: "",
  categoryId: "",
  price: "",
  stock: 0,
  trongLuongRieng: "",
  enableDiscount: false,
  discountPercent: 0,
  sizeOptionId: "",
  completionTime: "",
  mainImage: "",
  subImagesText: "",
  videoUrl: "",
  description: "",
  customerNote: "",
  adminNote: "",
  isNew: false,
  isActive: true,
};

export default function AdminProducts() {
  const sessionRef = useRef(null);

  const [state, setState] = useState({
    products: [],
    categories: [],
    sizeOptions: [],
    sizesLoading: false,
    sizeError: null,
    loading: true,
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
  });

  const [form, setForm] = useState(emptyForm);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  useEffect(() => {
    const session = createAdminProductsSession({
      adminProductService: adminProductApi,
      adminCategoryService: adminCategoryApi,
      adminSizeService: adminSizeApi,
      normalizeError: apiError,
    });
    sessionRef.current = session;

    const unsub = session.subscribe(() => {
      setState(session.getSnapshot());
    });

    session.loadCategories();
    session.loadProducts();

    return () => unsub();
  }, []);

  const {
    products,
    categories,
    sizeOptions,
    sizesLoading,
    sizeError,
    loading,
    error,
    isModalOpen,
    isEdit,
    saving,
    saveError,
    deletingProduct,
    deletingId,
    deleteError,
    togglingId,
    successMessage,
  } = state;

  const handleOpenAdd = () => {
    setForm({ ...emptyForm });
    sessionRef.current?.openCreate();
  };

  const handleOpenEdit = (p) => {
    const subText = Array.isArray(p.subImages) ? p.subImages.join("\n") : "";
    setForm({
      name: p.name || "",
      categoryId: p.categoryId != null ? String(p.categoryId) : "",
      price: p.price != null ? String(p.price) : "",
      stock: p.stock != null ? p.stock : 0,
      trongLuongRieng: p.trongLuongRieng != null ? String(p.trongLuongRieng) : "",
      enableDiscount: Boolean(p.enableDiscount),
      discountPercent: p.discountPercent || 0,
      sizeOptionId: p.sizeOptionId != null ? String(p.sizeOptionId) : "",
      completionTime: p.completionTime || "",
      mainImage: p.mainImage || "",
      subImagesText: subText,
      videoUrl: p.videoUrl || "",
      description: p.description || "",
      customerNote: p.customerNote || "",
      adminNote: p.adminNote || "",
      isNew: Boolean(p.isNew),
      isActive: p.isActive !== undefined ? Boolean(p.isActive) : true,
    });
    sessionRef.current?.openEdit(p);
    sessionRef.current?.loadSizeOptions(p.categoryId);
  };

  const handleCategoryChange = (categoryId) => {
    setForm((current) => ({ ...current, categoryId, sizeOptionId: "" }));
    sessionRef.current?.loadSizeOptions(categoryId);
  };

  const handleCloseModal = () => {
    sessionRef.current?.closeModal();
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const subImages = form.subImagesText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const payload = {
      name: form.name,
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      price: Number(form.price),
      stock: Number(form.stock),
      trongLuongRieng: form.trongLuongRieng ? Number(form.trongLuongRieng) : null,
      enableDiscount: Boolean(form.enableDiscount),
      discountPercent: Number(form.discountPercent || 0),
      sizeOptionId: form.sizeOptionId ? Number(form.sizeOptionId) : null,
      completionTime: form.completionTime,
      mainImage: form.mainImage,
      subImages,
      videoUrl: form.videoUrl,
      description: form.description,
      customerNote: form.customerNote,
      adminNote: form.adminNote,
      isNew: Boolean(form.isNew),
      isActive: Boolean(form.isActive),
    };

    sessionRef.current?.saveProduct(payload);
  };

  const handleToggleActive = (p) => {
    sessionRef.current?.toggleProductActive(p);
  };

  const handleOpenDelete = (p) => {
    sessionRef.current?.openDeleteConfirm(p);
  };

  const handleConfirmDelete = () => {
    if (deletingProduct?.id) {
      sessionRef.current?.deleteProduct(deletingProduct.id);
    }
  };

  const handleCloseDelete = () => {
    sessionRef.current?.closeDeleteConfirm();
  };

  // Filtered products list
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchSearch =
        !searchTerm.trim() ||
        p.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.description?.toLowerCase().includes(searchTerm.toLowerCase());

      const matchCategory =
        selectedCategory === "all" ||
        (p.categoryId != null && String(p.categoryId) === String(selectedCategory));

      return matchSearch && matchCategory;
    });
  }, [products, searchTerm, selectedCategory]);

  const previewPrice = useMemo(() => {
    const base = Number(form.price) || 0;
    if (!form.enableDiscount || !form.discountPercent) return null;
    return Math.max(0, base * (1 - Number(form.discountPercent) / 100));
  }, [form.price, form.enableDiscount, form.discountPercent]);

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end border-b border-[#DED9D0]/70 pb-5 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <ProductIcon size={24} className="text-[#849CA9]" />
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#332E29]">
              Quản lý sản phẩm
            </h1>
          </div>
          <p className="text-sm text-[#7A7369] mt-1">
            Quản lý kho hàng, giá bán, chi tiết thông số và trạng thái kinh doanh
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="bg-[#849CA9] text-white text-xs font-bold px-5 py-3 rounded-2xl shadow-[0_8px_15px_rgba(132,156,169,0.25)] hover:bg-[#708A96] transition-all flex items-center gap-2 cursor-pointer"
        >
          <span className="text-sm">+</span> Thêm tác phẩm mới
        </button>
      </div>

      {/* ── FEEDBACK ALERTS ── */}
      {successMessage && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckIcon size={18} />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => sessionRef.current?.clearFeedback()}
            className="text-emerald-600 hover:text-emerald-900 font-bold px-2 py-0.5 cursor-pointer"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      )}

      {deleteError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertCircleIcon size={18} />
            <span>{deleteError}</span>
          </div>
          <button
            type="button"
            onClick={() => sessionRef.current?.clearFeedback()}
            className="text-rose-600 hover:text-rose-900 font-bold px-2 py-0.5 cursor-pointer"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      )}

      {/* ── FILTERS & SEARCH ── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {/* Category Filter */}
          <div className="relative inline-block w-full sm:w-auto">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className={`${inputCls} appearance-none pr-10 min-w-[200px] cursor-pointer font-medium text-xs bg-[#E2DACF]`}
            >
              <option value="all">TẤT CẢ DANH MỤC</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDownIcon />
          </div>

          {/* Search Input */}
          <div className="w-full sm:w-64 relative">
            <input
              type="text"
              placeholder="Tìm kiếm tác phẩm..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={inputCls}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#A39B8F] hover:text-[#332E29]"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="text-xs text-[#849CA9] font-mono font-medium self-end sm:self-center">
          Hiển thị {filteredProducts.length} / {products.length} tác phẩm
        </div>
      </div>

      {/* ── CONTENT AREA ── */}
      {loading ? (
        <div className="py-20 text-center text-[#A39B8F] font-serif italic text-sm">
          Đang tải dữ liệu sản phẩm...
        </div>
      ) : error ? (
        <div className="py-12 text-center text-[#D48A7A] text-sm">
          <p className="font-bold">Đã có lỗi xảy ra</p>
          <p className="text-xs mt-1 text-[#7A7369]">{error}</p>
          <button
            type="button"
            onClick={() => sessionRef.current?.loadProducts()}
            className="mt-4 px-4 py-2 rounded-xl bg-[#849CA9] text-white text-xs font-bold shadow-md hover:bg-[#708A96]"
          >
            Thử lại
          </button>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="py-16 text-center text-[#A39B8F] text-sm italic bg-[#EBE7E0]/40 rounded-3xl border border-dashed border-[#DED9D0]">
          Không tìm thấy sản phẩm nào phù hợp với điều kiện tìm kiếm.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProducts.map((product) => (
            <div
              key={product.id}
              className={`rounded-[1.8rem] bg-[#EBE7E0] transition-all shadow-[6px_6px_15px_rgba(135,125,110,0.18),_-4px_-4px_12px_rgba(255,255,255,0.85)] ${
                !product.isActive ? "opacity-60 bg-[#E5E0D8]" : ""
              }`}
            >
              {/* ── DESKTOP ROW (>= lg) ── */}
              <div className="hidden lg:grid lg:grid-cols-[56px_1.8fr_1.2fr_1fr_1fr_100px_auto] gap-4 items-center px-6 py-4">
                {/* Image */}
                <img
                  src={product.mainImage || "https://placehold.co/100?text=No+Image"}
                  alt={product.name}
                  className="w-12 h-12 object-cover rounded-2xl shadow-inner border border-white/50 bg-[#E2DACF]"
                  onError={(e) => {
                    e.currentTarget.src = "https://placehold.co/100?text=No+Image";
                  }}
                />

                {/* Name & Badges */}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold text-[#849CA9]">
                      #{product.id}
                    </span>
                    <p className="font-serif font-semibold text-[#332E29] text-sm line-clamp-1">
                      {product.name}
                    </p>
                  </div>
                  <div className="flex gap-1.5 mt-1 flex-wrap items-center">
                    {product.isNew && (
                      <span className="text-[8px] bg-[#849CA9] text-white px-1.5 py-0.5 rounded-md font-bold tracking-wider">
                        NEW
                      </span>
                    )}
                    {product.enableDiscount && (
                      <span className="text-[8px] bg-[#D48A7A] text-white px-1.5 py-0.5 rounded-md font-bold tracking-wider">
                        -{product.discountPercent}%
                      </span>
                    )}
                  </div>
                </div>

                {/* Category & Details */}
                <div className="text-xs text-[#7A7369] space-y-0.5">
                  <p className="font-medium text-[#332E29]">
                    {product.categoryName || "Chưa phân loại"}
                  </p>
                  <p className="text-[11px] text-[#A39B8F] font-mono">
                    KT: {product.size || product.sizeOptionName || "—"} | HT:{" "}
                    {product.completionTime || "Có sẵn"}
                  </p>
                </div>

                {/* Price & Discount */}
                <div>
                  <span className="font-mono text-sm font-bold text-[#332E29]">
                    {(product.price || 0).toLocaleString("vi-VN")}đ
                  </span>
                  {product.enableDiscount && (
                    <p className="text-[#D48A7A] text-[10px] font-bold font-mono mt-0.5">
                      →{" "}
                      {(
                        product.price * (1 - (product.discountPercent || 0) / 100)
                      ).toLocaleString("vi-VN")}
                      đ
                    </p>
                  )}
                </div>

                {/* Stock */}
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#A39B8F] mb-0.5">
                    Tồn kho
                  </p>
                  {product.stock <= 0 ? (
                    <span className="text-[10px] bg-[#D48A7A]/20 text-[#D48A7A] font-bold px-2 py-0.5 rounded-full inline-block">
                      Hết hàng
                    </span>
                  ) : product.stock <= 5 ? (
                    <span className="text-[10px] bg-amber-500/15 text-amber-700 font-bold px-2 py-0.5 rounded-full font-mono inline-block">
                      Sắp hết ({product.stock})
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold font-mono text-[#849CA9]">
                      {product.stock} sp
                    </span>
                  )}
                </div>

                {/* Active Switch */}
                <div className="flex flex-col items-center justify-center">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#A39B8F] mb-1">
                    {product.isActive ? "Hiển thị" : "Ngừng bán"}
                  </p>
                  <button
                    type="button"
                    disabled={togglingId === product.id}
                    title={
                      togglingId === product.id
                        ? "Đang cập nhật..."
                        : product.isActive
                        ? "Bấm để ngừng bán"
                        : "Bấm để mở bán lại"
                    }
                    onClick={() => handleToggleActive(product)}
                    className={`w-11 h-6 rounded-full p-0.5 transition-all duration-300 relative shadow-inner ${
                      togglingId === product.id
                        ? "cursor-not-allowed opacity-50"
                        : "cursor-pointer"
                    } ${product.isActive ? "bg-[#849CA9]" : "bg-[#DED9D0]"}`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow-[2px_2px_5px_rgba(0,0,0,0.15)] transform transition-all duration-300 ${
                        product.isActive ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(product)}
                    className="px-3 py-1.5 rounded-xl bg-[#F3EFEB] text-[#849CA9] font-bold text-xs shadow-[3px_3px_8px_rgba(135,125,110,0.2),_-3px_-3px_8px_rgba(255,255,255,0.8)] hover:scale-105 transition-transform cursor-pointer"
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDelete(product)}
                    className="px-3 py-1.5 rounded-xl bg-[#F3EFEB] text-[#D48A7A] font-bold text-xs shadow-[3px_3px_8px_rgba(135,125,110,0.2),_-3px_-3px_8px_rgba(255,255,255,0.8)] hover:scale-105 transition-transform cursor-pointer"
                  >
                    Xóa
                  </button>
                </div>
              </div>

              {/* ── MOBILE CARD (< lg) ── */}
              <div className="lg:hidden p-4 sm:p-5 flex flex-col gap-3">
                {/* Top: Image + Name + Badges + Category */}
                <div className="flex items-start gap-3">
                  <img
                    src={product.mainImage || "https://placehold.co/100?text=No+Image"}
                    alt={product.name}
                    className="w-14 h-14 object-cover rounded-2xl shadow-inner border border-white/50 bg-[#E2DACF] shrink-0"
                    onError={(e) => {
                      e.currentTarget.src = "https://placehold.co/100?text=No+Image";
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-bold text-[#849CA9]">
                        #{product.id}
                      </span>
                      <p className="font-serif font-semibold text-[#332E29] text-sm truncate">
                        {product.name}
                      </p>
                    </div>
                    <div className="flex gap-1.5 mt-1 flex-wrap items-center">
                      {product.isNew && (
                        <span className="text-[8px] bg-[#849CA9] text-white px-1.5 py-0.5 rounded-md font-bold tracking-wider">
                          NEW
                        </span>
                      )}
                      {product.enableDiscount && (
                        <span className="text-[8px] bg-[#D48A7A] text-white px-1.5 py-0.5 rounded-md font-bold tracking-wider">
                          -{product.discountPercent}%
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#7A7369] mt-1 font-medium truncate">
                      {product.categoryName || "Chưa phân loại"}
                    </p>
                  </div>
                </div>

                {/* Middle: Details & Price & Stock */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 py-2.5 px-3.5 rounded-xl bg-[#E5E0D8]/60 text-xs">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#A39B8F]">
                      Quy cách
                    </p>
                    <p className="text-[11px] text-[#332E29] font-mono truncate">
                      KT: {product.size || product.sizeOptionName || "—"}
                    </p>
                    <p className="text-[10px] text-[#7A7369] font-mono truncate">
                      HT: {product.completionTime || "Có sẵn"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#A39B8F]">
                      Giá bán
                    </p>
                    <p className="font-mono text-xs font-bold text-[#332E29]">
                      {(product.price || 0).toLocaleString("vi-VN")}đ
                    </p>
                    {product.enableDiscount && (
                      <p className="text-[#D48A7A] text-[10px] font-bold font-mono">
                        →{" "}
                        {(
                          product.price * (1 - (product.discountPercent || 0) / 100)
                        ).toLocaleString("vi-VN")}
                        đ
                      </p>
                    )}
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#A39B8F]">
                      Tồn kho
                    </p>
                    {product.stock <= 0 ? (
                      <span className="text-[10px] bg-[#D48A7A]/20 text-[#D48A7A] font-bold px-2 py-0.5 rounded-full inline-block">
                        Hết hàng
                      </span>
                    ) : product.stock <= 5 ? (
                      <span className="text-[10px] bg-amber-500/15 text-amber-700 font-bold px-2 py-0.5 rounded-full font-mono inline-block">
                        Sắp hết ({product.stock})
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold font-mono text-[#849CA9]">
                        {product.stock} sp
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom: Active Switch & Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-[#DED9D0]/60">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={togglingId === product.id}
                      title={
                        togglingId === product.id
                          ? "Đang cập nhật..."
                          : product.isActive
                          ? "Bấm để ngừng bán"
                          : "Bấm để mở bán lại"
                      }
                      onClick={() => handleToggleActive(product)}
                      className={`w-11 h-6 rounded-full p-0.5 transition-all duration-300 relative shadow-inner ${
                        togglingId === product.id
                          ? "cursor-not-allowed opacity-50"
                          : "cursor-pointer"
                      } ${product.isActive ? "bg-[#849CA9]" : "bg-[#DED9D0]"}`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow-[2px_2px_5px_rgba(0,0,0,0.15)] transform transition-all duration-300 ${
                          product.isActive ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                    <span className="text-[11px] font-semibold text-[#7A7369]">
                      {product.isActive ? "Hiển thị" : "Ngừng bán"}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(product)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#F3EFEB] text-[#849CA9] font-bold text-xs shadow-[3px_3px_8px_rgba(135,125,110,0.2),_-3px_-3px_8px_rgba(255,255,255,0.8)] hover:scale-105 transition-transform cursor-pointer"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenDelete(product)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#F3EFEB] text-[#D48A7A] font-bold text-xs shadow-[3px_3px_8px_rgba(135,125,110,0.2),_-3px_-3px_8px_rgba(255,255,255,0.8)] hover:scale-105 transition-transform cursor-pointer"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── CREATE / EDIT MODAL ── */}
      {isModalOpen && (
        <AdminModal
          onClose={handleCloseModal}
          closeOnBackdrop={!saving}
          ariaLabelledby="product-form-title"
          panelClassName="max-w-3xl max-h-[90dvh] overflow-y-auto p-6 sm:p-8"
        >
            <div className="flex justify-between items-center border-b border-[#DED9D0]/70 pb-4 mb-6">
              <h3 id="product-form-title" className="text-xl font-serif font-bold text-[#332E29]">
                {isEdit ? "Hiệu chỉnh thông số tác phẩm" : "Tạo mới hồ sơ tác phẩm"}
              </h3>
              <AdminModalCloseButton onClick={handleCloseModal} disabled={saving} />
            </div>

            {saveError && (
              <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                <span className="inline-flex items-center gap-2"><AlertCircleIcon size={17} /> {saveError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Tên + Danh mục */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <InputField label="Tên tác phẩm *">
                    <input
                      type="text"
                      required
                      placeholder="VD: Áo dài thêu hoa sen"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className={inputCls}
                    />
                  </InputField>
                </div>

                <InputField label="Danh mục">
                  <div className="relative">
                    <select
                      value={form.categoryId}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className={`${inputCls} appearance-none pr-10 cursor-pointer`}
                    >
                      <option value="">— Chưa phân loại —</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDownIcon />
                  </div>
                </InputField>
              </div>

              {/* Giá + Tồn kho + Trọng lượng */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <InputField label="Giá niêm yết (VNĐ) *">
                  <input
                    type="number"
                    required
                    min="0"
                    step="1000"
                    placeholder="VD: 550000"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className={inputCls}
                  />
                </InputField>

                <InputField label="Tồn kho *">
                  <input
                    type="number"
                    required
                    min="0"
                    placeholder="VD: 10"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className={inputCls}
                  />
                </InputField>

                <InputField
                  label="Trọng lượng (gram)"
                  hint="Dùng tính phí ship. Bỏ trống = dùng danh mục."
                >
                  <input
                    type="number"
                    min="0"
                    placeholder="VD: 350"
                    value={form.trongLuongRieng}
                    onChange={(e) => setForm({ ...form, trongLuongRieng: e.target.value })}
                    className={inputCls}
                  />
                </InputField>
              </div>

              {/* Giảm giá */}
              <div className="p-4 bg-[#EBE7E0]/70 rounded-2xl border border-white/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#332E29]">
                    <input
                      type="checkbox"
                      checked={form.enableDiscount}
                      onChange={(e) => setForm({ ...form, enableDiscount: e.target.checked })}
                      className="w-4 h-4 rounded text-[#849CA9] focus:ring-0"
                    />
                    Kích hoạt chương trình giảm giá
                  </label>

                  {form.enableDiscount && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#7A7369]">Phần trăm:</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={form.discountPercent}
                        onChange={(e) => setForm({ ...form, discountPercent: e.target.value })}
                        className="w-20 bg-[#E9E4DB] rounded-xl px-3 py-1.5 text-xs text-[#332E29] outline-none font-mono font-bold"
                      />
                      <span className="text-xs font-bold text-[#D48A7A]">%</span>
                    </div>
                  )}
                </div>

                {previewPrice !== null && (
                  <div className="text-xs text-[#7A7369] font-mono pt-1">
                    Giá sau chiết khấu:{" "}
                    <span className="font-bold text-[#D48A7A]">
                      {previewPrice.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                )}
              </div>

              {/* Kích thước & Thời gian hoàn thiện */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <InputField label="Kích thước">
                  <div className="relative">
                    <select
                      value={form.sizeOptionId}
                      onChange={(e) => setForm({ ...form, sizeOptionId: e.target.value })}
                      disabled={!form.categoryId || sizesLoading || sizeOptions.length === 0}
                      className={`${inputCls} appearance-none pr-10 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <option value="">
                        {!form.categoryId
                          ? "Chọn danh mục trước"
                          : sizesLoading
                            ? "Đang tải kích thước..."
                            : sizeOptions.length === 0
                              ? "Chưa có kích thước"
                              : "— Chọn kích thước —"}
                      </option>
                      {sizeOptions.map((size) => <option key={size.id} value={size.id}>{size.name}</option>)}
                    </select>
                    <ChevronDownIcon />
                  </div>
                  {form.categoryId && !sizesLoading && sizeOptions.length === 0 && !sizeError && (
                    <p className="mt-1.5 text-xs text-[#7A7369]">
                      Chưa có kích thước cho danh mục này. <Link to="/admin/sizes" className="font-bold text-[#849CA9] hover:underline">Quản lý Kích thước</Link>
                    </p>
                  )}
                  {sizeError && <p className="mt-1.5 text-xs text-rose-700">{sizeError}</p>}
                </InputField>

                <InputField
                  label="Thời gian hoàn thiện"
                  hint="VD: Có sẵn, 3-5 ngày may thêu..."
                >
                  <input
                    type="text"
                    placeholder="VD: 3-5 ngày"
                    value={form.completionTime}
                    onChange={(e) => setForm({ ...form, completionTime: e.target.value })}
                    className={inputCls}
                  />
                </InputField>
              </div>

              {/* Hình ảnh chính & Video */}
              <div className="p-4 bg-[#EBE7E0]/70 rounded-2xl border border-white/50 space-y-4">
                <InputField label="Đường dẫn ảnh chính (URL)">
                  <div className="flex items-center gap-3">
                    <input
                      type="url"
                      placeholder="https://example.com/product-main.jpg"
                      value={form.mainImage}
                      onChange={(e) => setForm({ ...form, mainImage: e.target.value })}
                      className={inputCls}
                    />
                    {form.mainImage && (
                      <img
                        src={form.mainImage}
                        alt="Preview"
                        className="w-10 h-10 object-cover rounded-xl shadow-md border border-white shrink-0"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    )}
                  </div>
                </InputField>

                <InputField
                  label="Danh sách ảnh chi tiết (Mỗi dòng một URL)"
                  hint="Nhập mỗi đường dẫn ảnh bổ trợ trên một dòng."
                >
                  <textarea
                    rows={3}
                    placeholder="https://example.com/sub-1.jpg&#10;https://example.com/sub-2.jpg"
                    value={form.subImagesText}
                    onChange={(e) => setForm({ ...form, subImagesText: e.target.value })}
                    className={`${inputCls} resize-none font-mono text-xs`}
                  />
                </InputField>

                <InputField label="Đường dẫn Video giới thiệu (URL)">
                  <input
                    type="url"
                    placeholder="https://example.com/demo.mp4"
                    value={form.videoUrl}
                    onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                    className={inputCls}
                  />
                </InputField>
              </div>

              {/* Mô tả & Ghi chú */}
              <InputField label="Mô tả tác phẩm">
                <textarea
                  rows={3}
                  placeholder="Mô tả chi tiết chất liệu, hoa văn, cảm hứng thiết kế..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className={`${inputCls} resize-none`}
                />
              </InputField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <InputField
                  label="Ghi chú cho khách hàng"
                  hint="Hướng dẫn bảo quản, giặt ủi, may đo riêng..."
                >
                  <textarea
                    rows={2}
                    placeholder="Giặt tay nhẹ nhàng, không vắt mạnh..."
                    value={form.customerNote}
                    onChange={(e) => setForm({ ...form, customerNote: e.target.value })}
                    className={`${inputCls} resize-none`}
                  />
                </InputField>

                <InputField
                  label="Ghi chú nội bộ Admin"
                  hint="Chỉ hiển thị cho người quản trị..."
                >
                  <textarea
                    rows={2}
                    placeholder="Phân công thợ bậc 3, nhập thêm chỉ DMC..."
                    value={form.adminNote}
                    onChange={(e) => setForm({ ...form, adminNote: e.target.value })}
                    className={`${inputCls} resize-none`}
                  />
                </InputField>
              </div>

              {/* Flags: isNew & isActive */}
              <div className="flex flex-wrap gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-[#332E29]">
                  <input
                    type="checkbox"
                    checked={form.isNew}
                    onChange={(e) => setForm({ ...form, isNew: e.target.checked })}
                    className="w-4 h-4 rounded text-[#849CA9] focus:ring-0"
                  />
                  Đánh dấu tác phẩm mới (Huy hiệu NEW)
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-[#332E29]">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-[#849CA9] focus:ring-0"
                  />
                  Đang kinh doanh (Hiển thị storefront)
                </label>
              </div>

              {/* Submit Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-[#DED9D0]/70">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#EBE7E0] text-[#7A7369] font-bold text-xs hover:bg-[#E2DACF] transition-all cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-[#849CA9] text-white font-bold text-xs shadow-md hover:bg-[#708A96] transition-all disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Đang lưu..." : isEdit ? "Cập nhật tác phẩm" : "Tạo tác phẩm"}
                </button>
              </div>
            </form>
        </AdminModal>
      )}

      {/* ── DELETE CONFIRMATION MODAL ── */}
      {deletingProduct && (
        <AdminModal
          onClose={handleCloseDelete}
          closeOnBackdrop={deletingId == null}
          ariaLabelledby="product-delete-title"
          panelClassName="max-w-md p-6 sm:p-8"
        >
            <div className="mb-3 flex justify-end">
              <AdminModalCloseButton onClick={handleCloseDelete} disabled={deletingId != null} />
            </div>
            <div className="text-center space-y-3">
              <AlertCircleIcon size={36} className="mx-auto text-[#D48A7A]" />
              <h3 id="product-delete-title" className="text-lg font-serif font-bold text-[#332E29]">
                Xác nhận xóa sản phẩm
              </h3>
              <p className="text-xs text-[#7A7369] leading-relaxed">
                Bạn có chắc chắn muốn xóa tác phẩm{" "}
                <span className="font-bold text-[#332E29] font-serif">
                  "{deletingProduct.name}"
                </span>{" "}
                (#{deletingProduct.id}) khỏi hệ thống?
              </p>
              <p className="text-[11px] text-[#A39B8F] italic">
                Lưu ý: Nếu sản phẩm đã phát sinh giao dịch hoặc được lưu trong đơn hàng / giỏ hàng,
                hệ thống sẽ từ chối xóa để đảm bảo toàn vẹn dữ liệu. Trong trường hợp đó, vui lòng
                chuyển sang trạng thái "Ngừng bán".
              </p>
            </div>

            {deleteError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs text-center font-medium">
                {deleteError}
              </div>
            )}

            <div className="flex justify-center gap-3 mt-6">
              <button
                type="button"
                onClick={handleCloseDelete}
                disabled={deletingId != null}
                className="px-5 py-2.5 rounded-xl bg-[#EBE7E0] text-[#7A7369] font-bold text-xs hover:bg-[#E2DACF] cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingId != null}
                className="px-5 py-2.5 rounded-xl bg-[#D48A7A] text-white font-bold text-xs shadow-md hover:bg-[#C27868] disabled:opacity-50 cursor-pointer"
              >
                {deletingId != null ? "Đang xóa..." : "Xác nhận xóa"}
              </button>
            </div>
        </AdminModal>
      )}
    </div>
  );
}
