import { useState, useEffect, useRef, useMemo } from "react";
import { adminCategoryApi } from "../../services/adminCategoryApi.js";
import { apiError } from "../../services/apiError.js";
import { createAdminCategoriesSession } from "../../services/createAdminCategoriesSession.js";
import { AlertCircleIcon, CheckIcon, CloseIcon, EditIcon, SparklesIcon, TagIcon, TrashIcon } from "../../components/CustomerIcon.jsx";
import AdminModal, { AdminModalCloseButton } from "../../components/AdminModal.jsx";
import AutoGrowTextarea from "../../components/AutoGrowTextarea.jsx";

const inputCls =
  "w-full bg-[#E9E4DB] rounded-xl px-4 py-2.5 text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)]";

export default function AdminCategories() {
  const sessionRef = useRef(null);

  const [state, setState] = useState({
    categories: [],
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
    trongLuongMacDinh: "500",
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

  const filteredCategories = useMemo(() => {
    if (!searchTerm.trim()) return state.categories;
    const term = searchTerm.trim().toLowerCase();
    return state.categories.filter((c) =>
      c.name.toLowerCase().includes(term) ||
      (c.description && c.description.toLowerCase().includes(term))
    );
  }, [state.categories, searchTerm]);

  const handleOpenAdd = () => {
    setFormData({
      name: "",
      description: "",
      trongLuongMacDinh: "500",
      isNew: false,
    });
    sessionRef.current?.openCreate();
  };

  const handleOpenEdit = (cat) => {
    setFormData({
      name: cat.name || "",
      description: cat.description || "",
      trongLuongMacDinh: cat.trongLuongMacDinh != null ? String(cat.trongLuongMacDinh) : "500",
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
              Danh mục
            </h1>
          </div>
          <p className="text-sm text-[#7A7369] mt-1">
            Quản lý các danh mục sản phẩm độc lập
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
          Đang tải danh sách danh mục...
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
        <div className="bg-[#EBE7E0] rounded-[2rem] shadow-[6px_6px_15px_rgba(135,125,110,0.15)] overflow-x-auto border border-white/40">
          <div className="min-w-[640px] grid grid-cols-[3fr_2fr_1fr_auto] bg-[#849CA9] text-white text-xs font-bold uppercase tracking-wider px-6 py-3.5">
            <div>Tên phân loại</div>
            <div>Mô tả</div>
            <div>Khối lượng (g)</div>
            <div className="text-right pr-2">Thao tác</div>
          </div>
          <div className="min-w-[640px] divide-y divide-[#DED9D0]/60">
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
                  className="grid grid-cols-[3fr_2fr_1fr_auto] gap-4 items-center px-6 py-3.5 text-sm font-semibold text-[#332E29] transition-colors hover:bg-[#E4DFD6]/60"
                >
                  <div className="font-serif tracking-wide flex items-center gap-1.5 truncate pr-2">
                    <span className="truncate">{c.name}</span>
                    {c.isNew && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 flex-shrink-0">
                        Mới
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#A39B8F] truncate pr-4">
                    {c.description || "—"}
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
        <AdminModal
          onClose={handleCloseModal}
          closeOnBackdrop={!saving}
          ariaLabelledby="category-form-title"
          panelClassName="max-w-lg max-h-[90dvh] overflow-y-auto p-6 sm:p-8"
        >
            <div className="mb-5 flex items-center justify-between gap-3 border-b border-[#DED9D0]/60 pb-3">
              <h3 id="category-form-title" className="flex items-center gap-2 text-xl font-serif font-bold text-[#332E29]">
                {isEdit ? <EditIcon size={20} className="text-[#849CA9]" /> : <SparklesIcon size={20} className="text-[#849CA9]" />}
                <span>{isEdit ? "Cập nhật danh mục" : "Tạo danh mục phân loại mới"}</span>
              </h3>
              <AdminModalCloseButton onClick={handleCloseModal} disabled={saving} />
            </div>

            {saveError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                <span className="inline-flex items-center gap-2"><AlertCircleIcon size={17} /> {saveError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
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
                    Khối lượng mặc định (gram) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={formData.trongLuongMacDinh}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        trongLuongMacDinh: e.target.value,
                      })
                    }
                    placeholder="500"
                    className={inputCls}
                  />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#A39B8F] mb-1.5">
                  Mô tả đặc điểm
                </label>
                <AutoGrowTextarea
                  rows="2"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder="Nhập mô tả ngắn về phân loại sản phẩm..."
                  className={`${inputCls} resize-y`}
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
        </AdminModal>
      )}

      {/* ── DELETE CONFIRMATION MODAL ── */}
      {deleteModalTarget && (
        <AdminModal
          onClose={handleCloseDeleteModal}
          closeOnBackdrop={deletingId !== deleteModalTarget.id}
          ariaLabelledby="category-delete-title"
          panelClassName="max-w-md p-6 sm:p-8"
        >
            <div className="mb-3 flex items-start justify-between gap-3">
              <h3 id="category-delete-title" className="flex items-center gap-2 text-lg font-serif font-bold text-[#332E29]">
                <TrashIcon size={20} className="text-[#D48A7A]" />
                <span>Xác nhận xóa danh mục</span>
              </h3>
              <AdminModalCloseButton
                onClick={handleCloseDeleteModal}
                disabled={deletingId === deleteModalTarget.id}
              />
            </div>

            <p className="text-xs text-[#7A7369] leading-relaxed mb-4">
              Bạn có chắc chắn muốn xóa danh mục{" "}
              <strong className="text-[#332E29] font-bold">
                &ldquo;{deleteModalTarget.name}&rdquo;
              </strong>
              ?
            </p>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] mb-5">
              Lưu ý: Hệ thống sẽ từ chối xóa nếu danh mục đang chứa sản phẩm hoặc kích thước.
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
        </AdminModal>
      )}
    </div>
  );
}
