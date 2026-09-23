import { useState, useEffect, useRef, useMemo } from "react";
import { adminCategoryApi } from "../../services/adminCategoryApi.js";
import { apiError } from "../../services/apiError.js";
import { createAdminCategoriesSession } from "../../services/createAdminCategoriesSession.js";
import { getDescendantIds } from "../../services/categoryTreeHelper.js";
import { AlertCircleIcon, CheckIcon, CloseIcon, EditIcon, SparklesIcon, TagIcon, TrashIcon } from "../../components/CustomerIcon.jsx";

const PRODUCT_TYPES = [
  { value: "", label: "— Kế thừa / Không có size cố định —" },
  { value: "TRANH", label: "TRANH — 9, 13, 16, 21 cm" },
  { value: "DONG_HO", label: "ĐỒNG HỒ — 13, 16, 21 cm" },
  { value: "THIEP", label: "THIỆP — 7, 9, 11 cm" },
  { value: "BOOKMARK", label: "BOOKMARK — 5x12 cm" },
  { value: "KEP", label: "KẸP TÓC — 6, 7 cm" },
];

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
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2.5}
        d="M19 9l-7 7-7-7"
      />
    </svg>
  );
}

function ProductTypeBadge({ type }) {
  if (!type) {
    return <span className="text-[#A39B8F] text-[11px] italic">Kế thừa</span>;
  }
  const colors = {
    TRANH: "bg-[#849CA9]/20 text-[#3A606E] border border-[#849CA9]/30",
    DONG_HO: "bg-[#A39B8F]/20 text-[#544B43] border border-[#A39B8F]/30",
    THIEP: "bg-[#D48A7A]/20 text-[#8E4738] border border-[#D48A7A]/30",
    BOOKMARK: "bg-[#7A9B84]/20 text-[#31563B] border border-[#7A9B84]/30",
    KEP: "bg-[#9B849A]/20 text-[#593E58] border border-[#9B849A]/30",
  };
  const label =
    PRODUCT_TYPES.find((t) => t.value === type)?.label.split("—")[0].trim() || type;
  return (
    <span
      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg tracking-wider ${
        colors[type] || "bg-[#EBE7E0] text-[#7A7369]"
      }`}
    >
      {label}
    </span>
  );
}

export default function AdminCategories() {
  const sessionRef = useRef(null);

  const [state, setState] = useState({
    categories: [],
    hierarchicalCategories: [],
    loading: true,
    error: null,
    isModalOpen: false,
    isEdit: false,
    editingCategory: null,
    saving: false,
    saveError: null,
    deletingId: null,
    deleteError: null,
    successMessage: null,
  });

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    parentId: "",
    productType: "",
    trongLuongMacDinh: 500,
    isNew: false,
  });

  const [deleteModalTarget, setDeleteModalTarget] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    const session = createAdminCategoriesSession({
      adminCategoryService: adminCategoryApi,
      normalizeError: apiError,
    });
    sessionRef.current = session;

    const unsub = session.subscribe(() => {
      setState(session.getSnapshot());
    });

    session.loadCategories();

    return () => {
      unsub();
    };
  }, []);

  const excludedParentIds = useMemo(() => {
    if (!state.isEdit || !state.editingCategory?.id) return new Set();
    const currentId = Number(state.editingCategory.id);
    const descendants = getDescendantIds(currentId, state.categories);
    descendants.add(currentId);
    return descendants;
  }, [state.isEdit, state.editingCategory, state.categories]);

  const filteredCategories = useMemo(() => {
    if (!searchTerm.trim()) return state.hierarchicalCategories;
    const term = searchTerm.trim().toLowerCase();
    return state.hierarchicalCategories.filter((c) =>
      c.name.toLowerCase().includes(term) ||
      (c.description && c.description.toLowerCase().includes(term))
    );
  }, [state.hierarchicalCategories, searchTerm]);

  const handleOpenAdd = () => {
    setFormData({
      name: "",
      description: "",
      parentId: "",
      productType: "",
      trongLuongMacDinh: 500,
      isNew: false,
    });
    sessionRef.current?.openCreate();
  };

  const handleOpenEdit = (cat) => {
    setFormData({
      name: cat.name || "",
      description: cat.description || "",
      parentId: cat.parentId != null ? String(cat.parentId) : "",
      productType: cat.productType || "",
      trongLuongMacDinh: cat.trongLuongMacDinh != null ? cat.trongLuongMacDinh : 500,
      isNew: Boolean(cat.isNew),
    });
    sessionRef.current?.openEdit(cat);
  };

  const handleCloseModal = () => {
    sessionRef.current?.closeModal();
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    sessionRef.current?.saveCategory(formData);
  };

  const handlePromptDelete = (cat) => {
    setDeleteModalTarget(cat);
  };

  const handleConfirmDelete = async () => {
    if (!deleteModalTarget) return;
    await sessionRef.current?.deleteCategory(deleteModalTarget.id);
    // If delete was successful (no delete error), close modal
    const currentSnapshot = sessionRef.current?.getSnapshot();
    if (!currentSnapshot?.deleteError) {
      setDeleteModalTarget(null);
    }
  };

  const handleCloseDeleteModal = () => {
    setDeleteModalTarget(null);
    sessionRef.current?.clearFeedback();
  };

  const {
    loading,
    error,
    isModalOpen,
    isEdit,
    saving,
    saveError,
    deletingId,
    deleteError,
    successMessage,
  } = state;

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end border-b border-[#DED9D0]/70 pb-5 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <TagIcon size={24} className="text-[#849CA9]" />
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#332E29]">
              Cấu trúc Danh mục
            </h1>
          </div>
          <p className="text-sm text-[#7A7369] mt-1">
            Thiết lập danh mục sản phẩm, phân tầng cha / con và phân loại kích thước
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="bg-[#849CA9] text-white text-xs font-bold px-5 py-3 rounded-2xl shadow-[0_8px_15px_rgba(132,156,169,0.25)] hover:bg-[#708A96] transition-all flex items-center gap-2"
        >
          <span className="text-sm">+</span> Thêm danh mục mới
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
            className="text-emerald-600 hover:text-emerald-900 font-bold px-2 py-0.5"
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
            className="text-rose-600 hover:text-rose-900 font-bold px-2 py-0.5"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      )}

      {/* ── SEARCH & FILTER ── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="w-full sm:w-80 relative">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm kiếm danh mục..."
            className="w-full bg-[#E9E4DB] rounded-xl px-4 py-2 text-xs text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)]"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#7A7369] hover:text-[#332E29]"
            >
              <CloseIcon size={16} />
            </button>
          )}
        </div>
        <div className="text-xs text-[#7A7369] self-end sm:self-auto">
          Tổng số: <strong className="text-[#332E29]">{state.categories.length}</strong> danh mục
        </div>
      </div>

      {/* ── CATEGORY TABLE / LIST ── */}
      {loading ? (
        <div className="text-center text-[#A39B8F] py-20 italic font-serif">
          Đang tải cấu trúc cây danh mục...
        </div>
      ) : error ? (
        <div className="p-8 text-center bg-[#F3EFEB] rounded-3xl border border-[#DED9D0] text-rose-700">
          <p className="font-semibold text-sm mb-2">{error}</p>
          <button
            type="button"
            onClick={() => sessionRef.current?.loadCategories()}
            className="px-4 py-2 rounded-xl bg-[#849CA9] text-white text-xs font-bold hover:bg-[#708A96]"
          >
            Tải lại danh mục
          </button>
        </div>
      ) : (
        <div className="bg-[#EBE7E0] rounded-[2rem] shadow-[6px_6px_15px_rgba(135,125,110,0.15)] overflow-hidden border border-white/40">
          <div className="grid grid-cols-[3fr_2fr_1.5fr_1fr_auto] bg-[#849CA9] text-white text-xs font-bold uppercase tracking-wider px-6 py-3.5">
            <div>Tên phân loại</div>
            <div>Mô tả</div>
            <div>Loại size</div>
            <div>Khối lượng (g)</div>
            <div className="text-right pr-2">Thao tác</div>
          </div>
          <div className="divide-y divide-[#DED9D0]/60">
            {filteredCategories.length === 0 ? (
              <div className="text-center py-12 text-sm italic text-[#A39B8F]">
                {searchTerm
                  ? "Không tìm thấy danh mục phù hợp từ khóa tìm kiếm."
                  : "Chưa có danh mục nào được khởi tạo."}
              </div>
            ) : (
              filteredCategories.map((c) => (
                <div
                  key={c.id}
                  className={`grid grid-cols-[3fr_2fr_1.5fr_1fr_auto] gap-4 items-center px-6 py-3.5 text-sm transition-colors hover:bg-[#E4DFD6]/60 ${
                    c.level === 0 ? "font-semibold text-[#332E29]" : "text-[#5C544A]"
                  }`}
                >
                  <div className="font-serif tracking-wide flex items-center gap-1.5 truncate pr-2">
                    <span className="truncate">{c.displayName}</span>
                    {c.isNew && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 flex-shrink-0">
                        Mới
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#A39B8F] truncate pr-4">
                    {c.description || "—"}
                  </div>
                  <div>
                    <ProductTypeBadge type={c.productType} />
                  </div>
                  <div className="text-xs text-[#7A7369] font-mono">
                    {c.trongLuongMacDinh != null ? `${c.trongLuongMacDinh}g` : "500g"}
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(c)}
                      className="px-3 py-1 rounded-xl bg-[#F3EFEB] text-[#849CA9] font-bold text-xs hover:scale-105 transition-transform shadow-[2px_2px_5px_rgba(0,0,0,0.05)]"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === c.id}
                      onClick={() => handlePromptDelete(c)}
                      className="px-3 py-1 rounded-xl bg-[#F3EFEB] text-[#D48A7A] font-bold text-xs hover:scale-105 transition-transform shadow-[2px_2px_5px_rgba(0,0,0,0.05)] disabled:opacity-50"
                    >
                      {deletingId === c.id ? "..." : "Xóa"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ── CREATE / EDIT MODAL ── */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-[#332E29]/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-[#F3EFEB] w-full max-w-lg rounded-[2.5rem] p-6 sm:p-8 shadow-2xl border border-white/60 max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-serif font-bold text-[#332E29] mb-5 pb-3 border-b border-[#DED9D0]/60 flex items-center gap-2">
              {isEdit ? <EditIcon size={20} className="text-[#849CA9]" /> : <SparklesIcon size={20} className="text-[#849CA9]" />}
              <span>{isEdit ? "Cập nhật danh mục" : "Tạo danh mục phân loại mới"}</span>
            </h3>

            {saveError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                <span className="inline-flex items-center gap-2"><AlertCircleIcon size={17} /> {saveError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#A39B8F] mb-1.5">
                  Tên danh mục *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ví dụ: Đức Mẹ, Tranh cưới, Túi xách..."
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#A39B8F] mb-1.5">
                  Thuộc danh mục cha
                </label>
                <div className="relative">
                  <select
                    value={formData.parentId}
                    onChange={(e) =>
                      setFormData({ ...formData, parentId: e.target.value })
                    }
                    className={`${inputCls} appearance-none pr-10 cursor-pointer`}
                  >
                    <option value="">[Là danh mục gốc lớn nhất]</option>
                    {state.hierarchicalCategories
                      .filter((c) => !excludedParentIds.has(Number(c.id)))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.displayName}
                        </option>
                      ))}
                  </select>
                  <ChevronDownIcon />
                </div>
                {isEdit && (
                  <p className="text-[10px] text-[#A39B8F] mt-1 pl-1">
                    * Không thể chọn chính danh mục này hoặc danh mục con của nó làm danh mục cha.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#A39B8F] mb-1.5">
                    Loại size áp dụng
                  </label>
                  <div className="relative">
                    <select
                      value={formData.productType}
                      onChange={(e) =>
                        setFormData({ ...formData, productType: e.target.value })
                      }
                      className={`${inputCls} appearance-none pr-10 cursor-pointer`}
                    >
                      {PRODUCT_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDownIcon />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#A39B8F] mb-1.5">
                    Khối lượng mặc định (gram)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="10"
                    value={formData.trongLuongMacDinh}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        trongLuongMacDinh: e.target.value ? Number(e.target.value) : 500,
                      })
                    }
                    placeholder="500"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#A39B8F] mb-1.5">
                  Mô tả đặc điểm
                </label>
                <textarea
                  rows="2"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder="Nhập mô tả ngắn về phân loại sản phẩm..."
                  className={inputCls}
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="categoryIsNew"
                  checked={formData.isNew}
                  onChange={(e) =>
                    setFormData({ ...formData, isNew: e.target.checked })
                  }
                  className="rounded border-[#A39B8F] text-[#849CA9] focus:ring-[#849CA9] cursor-pointer"
                />
                <label
                  htmlFor="categoryIsNew"
                  className="text-xs font-semibold text-[#5C544A] cursor-pointer select-none"
                >
                  Đánh dấu danh mục mới (New badge)
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#DED9D0]/60">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 text-sm text-[#7A7369] hover:bg-[#DED9D0]/40 rounded-xl transition-colors font-medium"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2 bg-[#849CA9] text-white font-bold text-sm rounded-xl disabled:opacity-60 shadow-md hover:bg-[#708A96] transition-all flex items-center gap-2"
                >
                  {saving ? "Đang xử lý..." : isEdit ? "Lưu thay đổi" : "Tạo danh mục"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DELETE CONFIRMATION MODAL ── */}
      {deleteModalTarget && (
        <div className="fixed inset-0 bg-[#332E29]/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-[#F3EFEB] w-full max-w-md rounded-[2.5rem] p-6 sm:p-8 shadow-2xl border border-white/60">
            <h3 className="text-lg font-serif font-bold text-[#332E29] mb-3 flex items-center gap-2">
              <TrashIcon size={20} className="text-[#D48A7A]" />
              <span>Xác nhận xóa danh mục</span>
            </h3>

            <p className="text-xs text-[#7A7369] leading-relaxed mb-4">
              Bạn có chắc chắn muốn xóa danh mục{" "}
              <strong className="text-[#332E29] font-bold">
                &ldquo;{deleteModalTarget.name}&rdquo;
              </strong>
              ?
            </p>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] mb-5">
              Lưu ý: Hệ thống sẽ từ chối xóa nếu danh mục đang chứa sản phẩm hoặc có danh mục con trực thuộc.
            </div>

            {deleteError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold animate-shake">
                <span className="inline-flex items-center gap-2"><AlertCircleIcon size={17} /> {deleteError}</span>
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={handleCloseDeleteModal}
                className="px-4 py-2 text-xs font-semibold text-[#7A7369] hover:bg-[#DED9D0]/40 rounded-xl transition-colors"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={deletingId === deleteModalTarget.id}
                onClick={handleConfirmDelete}
                className="px-5 py-2 bg-[#D48A7A] text-white font-bold text-xs rounded-xl disabled:opacity-60 shadow-md hover:bg-[#C07767] transition-all"
              >
                {deletingId === deleteModalTarget.id ? "Đang xóa..." : "Xác nhận xóa"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
