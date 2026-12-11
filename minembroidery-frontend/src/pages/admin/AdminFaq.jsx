import { useEffect, useState } from "react";
import { BotIcon } from "../../components/CustomerIcon";
import AdminModal, { AdminModalCloseButton } from "../../components/AdminModal";
import { adminAiMonitoringApi } from "../../services/adminAiMonitoringApi";
import { apiError } from "../../services/apiError";

const inputClass = "w-full rounded-xl border border-[#D5C9B9] bg-white/80 px-4 py-2.5 text-sm outline-none focus:border-[#849CA9]";
const buttonClass = "rounded-xl bg-[#849CA9] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";

export default function AdminFaq() {
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [form, setForm] = useState({ question: "", answer: "", category: "" });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    adminAiMonitoringApi.listFaq(page)
      .then((result) => { if (active) setData(result); })
      .catch((cause) => { if (active) setError(apiError(cause).message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, revision]);

  function openForm(item) {
    setError("");
    setEditing(item || {});
    setForm(item ? { question: item.question, answer: item.answer, category: item.category || "" } : { question: "", answer: "", category: "" });
  }

  async function save(event) {
    event.preventDefault();
    if (!form.question.trim() || !form.answer.trim()) { setError("Vui lòng nhập câu hỏi và câu trả lời."); return; }
    setSaving(true); setError("");
    try {
      if (editing.id) await adminAiMonitoringApi.updateFaq(editing.id, form);
      else await adminAiMonitoringApi.createFaq(form);
      setEditing(null);
      if (!editing.id && page !== 0) setPage(0); else setRevision((value) => value + 1);
    } catch (cause) { setError(apiError(cause).message); }
    finally { setSaving(false); }
  }

  async function toggle(item) {
    setSaving(true); setError("");
    try { await adminAiMonitoringApi.setFaqActive(item.id, !item.isActive); setRevision((value) => value + 1); }
    catch (cause) { setError(apiError(cause).message); }
    finally { setSaving(false); }
  }

  async function remove() {
    setSaving(true); setError("");
    try {
      await adminAiMonitoringApi.deleteFaq(deleting.id);
      setDeleting(null);
      if (page > 0 && data?.content?.length === 1) setPage(page - 1); else setRevision((value) => value + 1);
    } catch (cause) { setError(apiError(cause).message); }
    finally { setSaving(false); }
  }

  return <section className="admin-faq-panel">
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <p className="text-sm text-[#62564A]">Thông tin cửa hàng cho trợ lý tham khảo.</p>
      <button type="button" onClick={() => openForm(null)} className={buttonClass}>+ Thêm FAQ</button>
    </div>
    {error && !editing && !deleting && <p role="alert" className="mb-3 text-sm text-[#A45F52]">{error} <button type="button" onClick={() => setRevision((value) => value + 1)} className="underline">Thử lại</button></p>}
    <div className="admin-scroll overflow-x-auto">
      <table className="w-full min-w-[700px] text-left text-sm">
        <thead className="admin-table-heading"><tr><th className="p-3">Câu hỏi</th><th className="p-3">Câu trả lời</th><th className="p-3">Danh mục</th><th className="p-3">Trạng thái</th><th className="p-3">Thao tác</th></tr></thead>
        <tbody>
          {loading ? <tr><td colSpan="5" className="p-6 text-left text-[#7A7369]">Đang tải FAQ...</td></tr> : !data?.content?.length ? null : data.content.map((item) => <tr key={item.id} className="border-b border-[#D5C9B9]/50 align-top">
            <td className="p-3 max-w-[240px] break-words">{item.question}</td><td className="p-3 max-w-[280px] whitespace-pre-wrap break-words"><span className="line-clamp-3">{item.answer}</span></td><td className="p-3">{item.category || "—"}</td>
            <td className="p-3"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs ${item.isActive ? "bg-green-100 text-green-800" : "bg-[#E2DACF] text-[#7A7369]"}`}>{item.isActive ? "Đang bật" : "Đang tắt"}</span></td>
            <td className="p-3"><div className="flex gap-2 whitespace-nowrap"><button type="button" disabled={saving} onClick={() => toggle(item)} className="text-[#607F91] underline disabled:opacity-50">{item.isActive ? "Tắt" : "Bật"}</button><button type="button" disabled={saving} onClick={() => openForm(item)} className="text-[#607F91] underline">Sửa</button><button type="button" disabled={saving} onClick={() => { setError(""); setDeleting(item); }} className="text-[#A45F52] underline">Xóa</button></div></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {!loading && !data?.content?.length && <div className="admin-faq-empty text-[#62564A]"><BotIcon size={24} /><p className="font-semibold">Chưa có FAQ nào</p><p>Thêm câu hỏi thường gặp để trợ lý trả lời chính xác hơn.</p></div>}
    {data?.totalPages > 1 && <div className="admin-pagination"><span>Trang {page + 1} / {data.totalPages}</span><div className="flex items-center gap-2"><button type="button" disabled={page === 0 || loading} onClick={() => setPage(page - 1)} className="text-[#607F91] disabled:opacity-40">Trang trước</button><button type="button" disabled={page + 1 >= data.totalPages || loading} onClick={() => setPage(page + 1)} className="text-[#607F91] disabled:opacity-40">Trang sau</button></div></div>}

    {editing && <AdminModal onClose={() => !saving && setEditing(null)} closeOnBackdrop={!saving} ariaLabelledby="faq-form-title" panelClassName="admin-scroll max-w-xl max-h-[90dvh] overflow-y-auto p-6 sm:p-8">
      <div className="flex items-center justify-between mb-5"><h2 id="faq-form-title" className="font-sans text-xl">{editing.id ? "Sửa FAQ" : "Thêm FAQ"}</h2><AdminModalCloseButton disabled={saving} onClick={() => setEditing(null)} /></div>
      <form onSubmit={save} className="space-y-4">
        <label className="block text-sm text-[#7A7369]">Câu hỏi *<textarea required maxLength={500} rows={3} value={form.question} onChange={(event) => setForm({ ...form, question: event.target.value })} className={`${inputClass} mt-1`} /></label>
        <label className="block text-sm text-[#7A7369]">Câu trả lời *<textarea required rows={5} value={form.answer} onChange={(event) => setForm({ ...form, answer: event.target.value })} className={`${inputClass} mt-1`} /></label>
        <label className="block text-sm text-[#7A7369]">Danh mục<input maxLength={255} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className={`${inputClass} mt-1`} /></label>
        {error && <p role="alert" className="text-sm text-[#A45F52]">{error}</p>}
        <div className="flex justify-end gap-3"><button type="button" disabled={saving} onClick={() => setEditing(null)} className="px-4 py-2 text-sm text-[#7A7369]">Hủy</button><button disabled={saving} className={buttonClass}>{saving ? "Đang lưu..." : "Lưu"}</button></div>
      </form>
    </AdminModal>}
    {deleting && <AdminModal onClose={() => !saving && setDeleting(null)} closeOnBackdrop={!saving} ariaLabelledby="faq-delete-title" panelClassName="max-w-md p-6 sm:p-8">
      <div className="flex items-center justify-between mb-4"><h2 id="faq-delete-title" className="font-sans text-xl">Xác nhận xóa FAQ</h2><AdminModalCloseButton disabled={saving} onClick={() => setDeleting(null)} /></div>
      <p className="text-sm text-[#7A7369] break-words">Xóa câu hỏi “{deleting.question}”?</p>
      {error && <p role="alert" className="mt-3 text-sm text-[#A45F52]">{error}</p>}
      <div className="flex justify-end gap-3 mt-5"><button type="button" disabled={saving} onClick={() => setDeleting(null)} className="px-4 py-2 text-sm text-[#7A7369]">Hủy</button><button type="button" disabled={saving} onClick={remove} className="rounded-xl bg-[#D48A7A] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Đang xóa..." : "Xóa"}</button></div>
    </AdminModal>}
  </section>;
}
