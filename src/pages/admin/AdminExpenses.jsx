import { useState, useEffect, useRef } from "react";
import { adminExpenseApi } from "../../services/adminExpenseApi";
import { apiError } from "../../services/apiError";
import { createAdminExpensesSession } from "../../services/createAdminExpensesSession";
import { EditIcon, TrashIcon, WalletIcon } from "../../components/CustomerIcon";

function formatMoney(amount) {
  if (amount == null) return "0đ";
  return `${Number(amount).toLocaleString("vi-VN")}đ`;
}

function formatDateDisplay(dateStr) {
  if (!dateStr) return "—";
  try {
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return new Date(dateStr).toLocaleDateString("vi-VN");
  } catch {
    return dateStr;
  }
}

const inputCls =
  "w-full bg-[#E9E4DB] rounded-xl px-4 py-2.5 text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)]";

function ExpenseFormModal({
  isOpen,
  initialData,
  isSaving,
  error,
  onClose,
  onSubmit,
}) {
  const [name, setName] = useState(initialData?.name || "");
  const [amount, setAmount] = useState(
    initialData?.amount != null ? String(initialData.amount) : ""
  );
  const [date, setDate] = useState(
    initialData?.date || new Date().toISOString().slice(0, 10)
  );
  const [note, setNote] = useState(initialData?.note || "");
  const [clientError, setClientError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setClientError("Tên khoản chi không được để trống.");
      return;
    }
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      setClientError("Số tiền phải lớn hơn 0.");
      return;
    }
    if (!date) {
      setClientError("Ngày chi không được để trống.");
      return;
    }

    setClientError("");
    onSubmit({
      name: name.trim(),
      amount: numAmount,
      date,
      note: note.trim() ? note.trim() : null,
    });
  };

  const isEdit = Boolean(initialData?.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/40 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-[#F3EFEB] rounded-[2.5rem] w-full max-w-lg p-6 sm:p-8 shadow-[12px_16px_45px_rgba(135,125,110,0.35)] border border-white/80 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 mb-6 border-b border-[#DED9D0]/70">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#849CA9]">
              {isEdit ? "Cập nhật" : "Tạo mới"}
            </span>
            <h3 className="text-2xl font-serif text-[#332E29]">
              {isEdit ? "Sửa khoản chi" : "Thêm khoản chi mới"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/70 hover:bg-white text-[#7A7369] flex items-center justify-center transition-all shadow-sm"
          >
            ✕
          </button>
        </div>

        {(clientError || error) && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-xl border border-red-200">
            {clientError || error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F] mb-1.5">
              Tên khoản chi *
            </label>
            <input
              type="text"
              required
              className={inputCls}
              placeholder="VD: Chỉ thêu cotton, Vải lanh..."
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F] mb-1.5">
                Số tiền (VNĐ) *
              </label>
              <input
                type="number"
                required
                min="100"
                step="100"
                className={inputCls}
                placeholder="VD: 150000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F] mb-1.5">
                Ngày chi *
              </label>
              <input
                type="date"
                required
                className={inputCls}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F] mb-1.5">
              Ghi chú
            </label>
            <textarea
              rows="3"
              className={`${inputCls} resize-none`}
              placeholder="Ghi chú chi tiết mục đích, hóa đơn..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#DED9D0]/60">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-2xl text-sm font-medium text-[#7A7369] hover:bg-[#DED9D0]/40 transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 rounded-2xl bg-[#849CA9] text-white text-sm font-bold tracking-wide shadow-[0_8px_15px_rgba(132,156,169,0.25)] hover:bg-[#70A1B7] hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? "Đang lưu..." : isEdit ? "Lưu thay đổi" : "Thêm khoản chi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DeleteConfirmModal({
  isOpen,
  expense,
  isDeleting,
  error,
  onClose,
  onConfirm,
}) {
  if (!isOpen || !expense) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/40 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-[#F3EFEB] rounded-[2.5rem] w-full max-w-md p-6 sm:p-8 shadow-[12px_16px_45px_rgba(135,125,110,0.35)] border border-white/80 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#DED9D0]/70">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-red-500">
              Cảnh báo
            </span>
            <h3 className="text-xl font-serif text-[#332E29]">
              Xác nhận xóa khoản chi
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/70 hover:bg-white text-[#7A7369] flex items-center justify-center transition-all shadow-sm"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-xl border border-red-200">
            {error}
          </div>
        )}

        <p className="text-sm text-[#7A7369] mb-6 leading-relaxed">
          Bạn có chắc chắn muốn xóa khoản chi{" "}
          <strong className="text-[#332E29]">{expense.name}</strong> trị giá{" "}
          <strong className="text-[#D48A7A] font-mono">
            {formatMoney(expense.amount)}
          </strong>{" "}
          (ngày {formatDateDisplay(expense.date)}) không? Hành động này không thể hoàn tác.
        </p>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-5 py-2.5 rounded-2xl text-sm font-medium text-[#7A7369] hover:bg-[#DED9D0]/40 transition-colors"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-6 py-2.5 rounded-2xl bg-red-600 text-white text-sm font-bold tracking-wide shadow-[0_8px_15px_rgba(220,38,38,0.25)] hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDeleting ? "Đang xóa..." : "Xóa khoản chi"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminExpenses() {
  const [session] = useState(() =>
    createAdminExpensesSession({
      adminExpenseService: adminExpenseApi,
      normalizeError: apiError,
    })
  );

  const [state, setState] = useState(session.getSnapshot);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingExpense, setDeletingExpense] = useState(null);

  // Filter local states for inputs
  const [searchInput, setSearchInput] = useState(state.query);
  const [fromDateInput, setFromDateInput] = useState(state.fromDate);
  const [toDateInput, setToDateInput] = useState(state.toDate);
  const debounceTimerRef = useRef(null);

  useEffect(() => {
    const unsub = session.subscribe(() => {
      setState(session.getSnapshot());
    });
    session.loadExpenses();
    return unsub;
  }, [session]);

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchInput(val);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      session.setQuery(val);
    }, 400);
  };

  const handleFromDateChange = (val) => {
    setFromDateInput(val);
    session.setFromDate(val);
  };

  const handleToDateChange = (val) => {
    setToDateInput(val);
    session.setToDate(val);
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setFromDateInput("");
    setToDateInput("");
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    session.setQuery("");
    session.setDateRange({ from: "", to: "" });
  };

  const openCreateModal = () => {
    setEditingExpense(null);
    session.clearSaveError();
    setFormModalOpen(true);
  };

  const openEditModal = (expense) => {
    setEditingExpense(expense);
    session.clearSaveError();
    setFormModalOpen(true);
  };

  const handleFormSubmit = async (payload) => {
    if (editingExpense) {
      const res = await session.updateExpense(editingExpense.id, payload);
      if (res) {
        setFormModalOpen(false);
        setEditingExpense(null);
      }
    } else {
      const res = await session.createExpense(payload);
      if (res) {
        setFormModalOpen(false);
      }
    }
  };

  const openDeleteModal = (expense) => {
    setDeletingExpense(expense);
    session.clearDeleteError();
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingExpense) return;
    const ok = await session.deleteExpense(deletingExpense.id);
    if (ok) {
      setDeleteModalOpen(false);
      setDeletingExpense(null);
    }
  };

  const hasActiveFilters =
    Boolean(state.query) || Boolean(state.fromDate) || Boolean(state.toDate);

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* ── HEADER & STATS ── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#DED9D0]/60 pb-6">
        <div>
          <span className="text-[11px] uppercase font-bold tracking-[0.2em] text-[#849CA9]">
            Quản trị tài chính
          </span>
          <h1 className="text-3xl font-serif text-[#332E29] mt-0.5">Chi phí</h1>
          <p className="text-sm text-[#7A7369] mt-1">
            Theo dõi chi tiêu nguyên vật liệu, vận hành và dòng tiền xưởng thêu.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center gap-2 bg-[#849CA9] text-white text-xs font-bold uppercase tracking-wider px-5 py-3 rounded-2xl shadow-[0_8px_15px_rgba(132,156,169,0.25)] hover:bg-[#70A1B7] hover:-translate-y-0.5 transition-all"
          >
            <span>＋</span>
            <span>Thêm khoản chi</span>
          </button>
        </div>
      </div>

      {/* ── STATS CARDS ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
            Tổng chi phí (theo bộ lọc)
          </span>
          <div className="text-2xl font-serif font-bold text-[#D48A7A] mt-2 font-mono">
            {formatMoney(state.filteredTotalAmount)}
          </div>
          <span className="text-[11px] text-[#7A7369] mt-1 block">
            Tổng cộng các khoản chi thỏa điều kiện
          </span>
        </div>

        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
            Số khoản chi
          </span>
          <div className="text-2xl font-serif font-bold text-[#332E29] mt-2 font-mono">
            {state.totalElements}
          </div>
          <span className="text-[11px] text-[#7A7369] mt-1 block">
            {state.totalPages > 1 ? `${state.totalPages} trang kết quả` : "Dữ liệu theo bộ lọc hiện tại"}
          </span>
        </div>
      </div>

      {/* ── SUCCESS NOTIFICATION ── */}
      {state.successMessage && (
        <div className="flex items-center justify-between p-4 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-200 text-sm animate-fadeIn">
          <span>✓ {state.successMessage}</span>
          <button
            type="button"
            onClick={() => session.clearSuccessMessage()}
            className="text-emerald-600 hover:text-emerald-900 font-bold ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── FILTER & SEARCH BAR ── */}
      <div className="bg-[#EBE7E0] rounded-2xl p-4 sm:p-5 shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Search */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F] mb-1">
              Tìm kiếm
            </label>
            <input
              type="text"
              placeholder="Tìm theo tên hoặc ghi chú..."
              className={inputCls}
              value={searchInput}
              onChange={handleSearchChange}
            />
          </div>

          {/* From Date */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F] mb-1">
              Từ ngày
            </label>
            <input
              type="date"
              className={inputCls}
              value={fromDateInput}
              onChange={(e) => handleFromDateChange(e.target.value)}
            />
          </div>

          {/* To Date */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F] mb-1">
              Đến ngày
            </label>
            <input
              type="date"
              className={inputCls}
              value={toDateInput}
              onChange={(e) => handleToDateChange(e.target.value)}
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-[#DED9D0]/40">
            <span className="text-xs text-[#7A7369]">
              Đang áp dụng bộ lọc
            </span>
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-semibold text-[#849CA9] hover:underline"
            >
              Xóa tất cả bộ lọc
            </button>
          </div>
        )}
      </div>

      {/* ── ERROR BANNER ── */}
      {state.error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-2xl border border-red-200 text-sm flex items-center justify-between">
          <span>{state.error}</span>
          <button
            type="button"
            onClick={() => session.loadExpenses()}
            className="px-3 py-1 bg-red-600 text-white rounded-xl text-xs font-semibold hover:bg-red-700"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ── EXPENSE LIST / TABLE ── */}
      {state.loading ? (
        <div className="text-center py-20 bg-white/40 rounded-3xl">
          <div className="inline-block w-8 h-8 border-4 border-[#849CA9] border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-sm font-serif italic text-[#7A7369]">
            Đang tải dữ liệu chi phí...
          </p>
        </div>
      ) : state.expenses.length === 0 ? (
        <div className="text-center py-20 bg-white/40 rounded-3xl border border-dashed border-[#DED9D0]">
          <WalletIcon size={36} className="mx-auto text-[#849CA9]" />
          <h3 className="text-lg font-serif text-[#332E29] mt-3">
            Không tìm thấy khoản chi nào
          </h3>
          <p className="text-sm text-[#7A7369] mt-1 max-w-sm mx-auto">
            {hasActiveFilters
              ? "Thử thay đổi từ khóa tìm kiếm hoặc khoảng thời gian để xem kết quả."
              : "Bấm '+ Thêm khoản chi' để ghi nhận chi phí đầu tiên của xưởng."}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 px-4 py-2 bg-[#849CA9] text-white text-xs font-bold rounded-xl"
            >
              Xóa bộ lọc
            </button>
          ) : (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 px-4 py-2 bg-[#849CA9] text-white text-xs font-bold rounded-xl"
            >
              + Thêm khoản chi
            </button>
          )}
        </div>
      ) : (
        <>
          {/* DESKTOP TABLE */}
          <div className="hidden md:block overflow-hidden rounded-2xl bg-[#F3EFEB] shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EBE7E0] border-b border-[#DED9D0]/70 text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F]">
                <tr>
                  <th className="py-4 px-5">Tên khoản chi</th>
                  <th className="py-4 px-5">Số tiền</th>
                  <th className="py-4 px-5">Ngày chi</th>
                  <th className="py-4 px-5">Ghi chú</th>
                  <th className="py-4 px-5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED9D0]/50">
                {state.expenses.map((expense) => (
                  <tr
                    key={expense.id}
                    className="hover:bg-white/60 transition-colors"
                  >
                    <td className="py-4 px-5 font-medium text-[#332E29]">
                      {expense.name}
                    </td>
                    <td className="py-4 px-5 font-mono font-bold text-[#D48A7A]">
                      {formatMoney(expense.amount)}
                    </td>
                    <td className="py-4 px-5 font-mono text-xs text-[#7A7369]">
                      {formatDateDisplay(expense.date)}
                    </td>
                    <td className="py-4 px-5 text-xs text-[#7A7369] max-w-xs truncate">
                      {expense.note || <span className="italic opacity-50">—</span>}
                    </td>
                    <td className="py-4 px-5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(expense)}
                          className="w-8 h-8 rounded-xl bg-[#F3EFEB] flex items-center justify-center text-xs text-[#7A7369] shadow-[2px_2px_5px_rgba(135,125,110,0.2),_-2px_-2px_5px_rgba(255,255,255,0.8)] hover:bg-[#849CA9] hover:text-white transition-all"
                          title="Sửa"
                        >
                          <EditIcon size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDeleteModal(expense)}
                          className="w-8 h-8 rounded-xl bg-[#F3EFEB] flex items-center justify-center text-xs text-[#7A7369] shadow-[2px_2px_5px_rgba(135,125,110,0.2),_-2px_-2px_5px_rgba(255,255,255,0.8)] hover:bg-red-600 hover:text-white transition-all"
                          title="Xóa"
                        >
                          <TrashIcon size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* MOBILE CARDS */}
          <div className="md:hidden space-y-3">
            {state.expenses.map((expense) => (
              <div
                key={expense.id}
                className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-4 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-serif font-bold text-[#332E29]">
                    {expense.name}
                  </h4>
                  <span className="font-mono font-bold text-[#D48A7A]">
                    {formatMoney(expense.amount)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-[#7A7369]">
                  <span>Ngày: {formatDateDisplay(expense.date)}</span>
                </div>

                {expense.note && (
                  <p className="text-xs text-[#7A7369] italic bg-white/40 p-2 rounded-xl">
                    {expense.note}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-[#DED9D0]/50">
                  <button
                    type="button"
                    onClick={() => openEditModal(expense)}
                    className="px-3 py-1.5 rounded-xl bg-[#F3EFEB] text-xs font-semibold text-[#7A7369] shadow-sm hover:bg-[#849CA9] hover:text-white transition-all"
                  >
                    <EditIcon size={15} /> Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => openDeleteModal(expense)}
                    className="px-3 py-1.5 rounded-xl bg-[#F3EFEB] text-xs font-semibold text-red-600 shadow-sm hover:bg-red-600 hover:text-white transition-all"
                  >
                    <TrashIcon size={15} /> Xóa
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* PAGINATION */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-[#DED9D0]/60">
            <span className="text-xs text-[#7A7369]">
              Trang {state.page + 1} / {Math.max(1, state.totalPages)} ({state.totalElements} khoản chi)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => session.prevPage()}
                disabled={state.first || state.page <= 0}
                className="px-4 py-2 rounded-xl bg-[#F3EFEB] text-xs font-bold text-[#332E29] shadow-[2px_2px_5px_rgba(135,125,110,0.15),_-2px_-2px_5px_rgba(255,255,255,0.8)] hover:bg-[#849CA9] hover:text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ← Trước
              </button>
              <button
                type="button"
                onClick={() => session.nextPage()}
                disabled={state.last || (state.totalPages > 0 && state.page + 1 >= state.totalPages)}
                className="px-4 py-2 rounded-xl bg-[#F3EFEB] text-xs font-bold text-[#332E29] shadow-[2px_2px_5px_rgba(135,125,110,0.15),_-2px_-2px_5px_rgba(255,255,255,0.8)] hover:bg-[#849CA9] hover:text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Sau →
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── CREATE / EDIT MODAL ── */}
      <ExpenseFormModal
        key={formModalOpen ? (editingExpense ? `edit-${editingExpense.id}` : "create") : "closed"}
        isOpen={formModalOpen}
        initialData={editingExpense}
        isSaving={state.saving}
        error={state.saveError}
        onClose={() => setFormModalOpen(false)}
        onSubmit={handleFormSubmit}
      />

      {/* ── DELETE CONFIRM MODAL ── */}
      <DeleteConfirmModal
        key={deleteModalOpen && deletingExpense ? `del-${deletingExpense.id}` : "del-closed"}
        isOpen={deleteModalOpen}
        expense={deletingExpense}
        isDeleting={state.deletingId !== null}
        error={state.deleteError}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
