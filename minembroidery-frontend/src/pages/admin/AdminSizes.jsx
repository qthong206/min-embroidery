import { useEffect, useMemo, useState } from "react";
import { adminCategoryApi } from "../../services/adminCategoryApi.js";
import { adminSizeApi } from "../../services/adminSizeApi.js";
import { apiError } from "../../services/apiError.js";
import { AlertCircleIcon, CloseIcon, RulerIcon, SearchIcon } from "../../components/CustomerIcon.jsx";
import AdminModal, { AdminModalCloseButton } from "../../components/AdminModal.jsx";

const inputCls = "w-full rounded-xl border border-transparent bg-[#E9E4DB] px-4 py-2.5 text-sm text-[#332E29] outline-none transition-all focus:border-[#849CA9]";

export default function AdminSizes() {
  const [sizes, setSizes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filterCategoryId, setFilterCategoryId] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [sizeCategoryIds, setSizeCategoryIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", categoryId: "" });

  const load = async (categoryId = filterCategoryId) => {
    setLoading(true);
    setError(null);
    try {
      const [sizeData, categoryData] = await Promise.all([
        adminSizeApi.getSizes(categoryId || null),
        categories.length ? Promise.resolve(categories) : adminCategoryApi.getCategories(),
      ]);
      setSizes(Array.isArray(sizeData) ? sizeData : []);
      setCategories(Array.isArray(categoryData) ? categoryData : []);
      setSizeCategoryIds((previous) => [...new Set([...(categoryId ? previous : []), ...(Array.isArray(sizeData) ? sizeData : []).map((size) => String(size.categoryId))])]);
    } catch (err) {
      setError(apiError(err).message || "Không thể tải danh sách kích thước.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([adminSizeApi.getSizes(), adminCategoryApi.getCategories()])
      .then(([sizeData, categoryData]) => {
        if (!active) return;
        setSizes(Array.isArray(sizeData) ? sizeData : []);
        setSizeCategoryIds([...new Set((Array.isArray(sizeData) ? sizeData : []).map((size) => String(size.categoryId)))]);
        setCategories(Array.isArray(categoryData) ? categoryData : []);
      })
      .catch((err) => {
        if (active) setError(apiError(err).message || "Không thể tải danh sách kích thước.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [Number(c.id), c.name])), [categories]);

  const filteredSizes = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("vi");
    return sizes.filter((size) => `${size.name} ${size.categoryName || categoryMap.get(Number(size.categoryId)) || ""}`.toLocaleLowerCase("vi").includes(query));
  }, [sizes, searchTerm, categoryMap]);

  const openCreate = () => {
    setEditing({ id: null });
    setForm({ name: "", categoryId: filterCategoryId || "" });
    setError(null);
  };

  const openEdit = (size) => {
    setEditing(size);
    setForm({ name: size.name || "", categoryId: String(size.categoryId || "") });
    setError(null);
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || !form.categoryId || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (editing?.id) await adminSizeApi.updateSize(editing.id, form);
      else await adminSizeApi.createSize(form);
      setSuccess(editing?.id ? "Cập nhật kích thước thành công." : "Thêm kích thước thành công.");
      setEditing(null);
      await load(filterCategoryId);
    } catch (err) {
      setError(apiError(err).message || "Không thể lưu kích thước.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting || saving) return;
    setSaving(true);
    setError(null);
    try {
      await adminSizeApi.deleteSize(deleting.id);
      setSuccess("Xóa kích thước thành công.");
      setDeleting(null);
      await load(filterCategoryId);
    } catch (err) {
      setError(apiError(err).message || "Không thể xóa kích thước.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-list-page admin-sizes-list flex flex-col gap-6 animate-fadeIn">
      <div className="flex flex-col items-start justify-between gap-4 border-b border-[#DED9D0]/70 pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-3">
            <RulerIcon size={24} className="text-[#849CA9]" />
            <h1 className="text-xl font-bold font-sans text-[#332E29] sm:text-2xl">Kích thước</h1>
          </div>
          <p className="mt-1 text-sm text-[#7A7369]">Quản lý kích thước được phép chọn theo từng danh mục</p>
        </div>
        <div className="admin-list-header-actions flex flex-wrap items-center gap-3">
          <span className="admin-total-badge">Tổng số: {sizes.length} kích thước</span>
          <button type="button" onClick={openCreate} className="rounded-2xl bg-[#849CA9] px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-[#708A96]">+ Thêm kích thước</button>
        </div>
      </div>

      {success && <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><span>{success}</span><button type="button" aria-label="Đóng thông báo" onClick={() => setSuccess(null)}><CloseIcon size={17} /></button></div>}
      {error && <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertCircleIcon size={18} /><span>{error}</span></div>}

      <div className="admin-list-filters">
        <div className="admin-reference-search">
          <SearchIcon size={17} />
          <input aria-label="Tìm kiếm kích thước" placeholder="Tìm theo kích thước hoặc danh mục..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
        </div>
        <div className="admin-filter-chips hide-scroll" aria-label="Lọc theo danh mục">
          <button type="button" aria-pressed={filterCategoryId === ""} onClick={() => { setFilterCategoryId(""); load(""); }}>Tất cả</button>
          {categories.filter((category) => sizeCategoryIds.includes(String(category.id))).map((category) => (
            <button key={category.id} type="button" aria-pressed={filterCategoryId === String(category.id)} onClick={() => { setFilterCategoryId(String(category.id)); load(String(category.id)); }}>{category.name}</button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-[2rem] border border-white/40 bg-[#EBE7E0] shadow-[6px_6px_15px_rgba(135,125,110,0.15)]">
        <div className="admin-table-heading admin-size-grid grid"><div>Kích thước</div><div>Danh mục</div><div>Thao tác</div></div>
        <div className="min-w-[640px] divide-y divide-[#DED9D0]/60">
          {loading ? <div className="p-12 text-center text-sm text-[#7A7369]">Đang tải dữ liệu...</div> : filteredSizes.length === 0 ? <div className="p-12 text-center text-sm text-[#7A7369]">{searchTerm ? "Không tìm thấy kích thước phù hợp." : "Chưa có kích thước cho danh mục này."}</div> : filteredSizes.map((size) => (
            <div key={size.id} className="admin-size-grid grid items-center py-4 text-sm text-[#332E29] hover:bg-[#E4DFD6]/60">
              <div className="font-semibold">{size.name}</div>
              <div>{size.categoryName || categoryMap.get(Number(size.categoryId)) || "—"}</div>
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => openEdit(size)} className="inline-flex items-center gap-1 rounded-xl bg-[#F3EFEB] px-3 py-1.5 font-bold text-[#849CA9]">Sửa</button>
                <button type="button" onClick={() => { setDeleting(size); setError(null); }} className="inline-flex items-center gap-1 rounded-xl bg-[#F3EFEB] px-3 py-1.5 font-bold text-[#D48A7A]">Xóa</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {editing && <AdminModal onClose={() => !saving && setEditing(null)} closeOnBackdrop={!saving} ariaLabelledby="size-form-title" panelClassName="max-w-md p-6 sm:p-8">
        <div className="mb-5 flex items-center justify-between border-b border-[#DED9D0] pb-3"><h2 id="size-form-title" className="text-xl font-bold font-sans text-[#332E29]">{editing.id ? "Sửa kích thước" : "Thêm kích thước"}</h2><AdminModalCloseButton onClick={() => setEditing(null)} disabled={saving} /></div>
        <form onSubmit={save} className="space-y-4">
          <div><label className="mb-1.5 block text-xs font-bold text-[#7A7369]">Tên / kích thước *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ví dụ: 20 × 30 cm" className={inputCls} /></div>
          <div><label className="mb-1.5 block text-xs font-bold text-[#7A7369]">Danh mục *</label><select required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className={inputCls}><option value="">Chọn danh mục</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="flex justify-end gap-3 pt-3"><button type="button" onClick={() => setEditing(null)} className="rounded-xl px-4 py-2 text-sm text-[#7A7369]">Hủy</button><button disabled={saving} className="rounded-xl bg-[#849CA9] px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{saving ? "Đang lưu..." : "Lưu"}</button></div>
        </form>
      </AdminModal>}

      {deleting && <AdminModal onClose={() => !saving && setDeleting(null)} closeOnBackdrop={!saving} ariaLabelledby="size-delete-title" panelClassName="max-w-md p-6 sm:p-8">
        <div className="mb-4 flex items-start justify-between"><h2 id="size-delete-title" className="text-lg font-bold font-sans text-[#332E29]">Xác nhận xóa kích thước</h2><AdminModalCloseButton onClick={() => setDeleting(null)} disabled={saving} /></div>
        <p className="mb-5 text-sm text-[#7A7369]">Xóa <strong className="text-[#332E29]">{deleting.name}</strong>? Hệ thống sẽ từ chối nếu kích thước đang được sản phẩm sử dụng.</p>
        <div className="flex justify-end gap-3"><button type="button" onClick={() => setDeleting(null)} className="rounded-xl px-4 py-2 text-sm text-[#7A7369]">Hủy</button><button type="button" onClick={remove} disabled={saving} className="rounded-xl bg-[#D48A7A] px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{saving ? "Đang xóa..." : "Xóa"}</button></div>
      </AdminModal>}
    </div>
  );
}
