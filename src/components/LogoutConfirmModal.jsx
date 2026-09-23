export default function LogoutConfirmModal({ open, pending, onCancel, onConfirm }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#332E29]/35 backdrop-blur-sm p-4" role="presentation" onClick={pending ? undefined : onCancel}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="logout-title" aria-describedby="logout-description"
        className="w-full max-w-md rounded-[2rem] bg-[#F3EFEB] p-6 sm:p-8 border border-white/80 shadow-[14px_18px_45px_rgba(70,60,50,0.28)]"
        onClick={(event) => event.stopPropagation()}>
        <h2 id="logout-title" className="font-serif text-xl sm:text-2xl font-bold text-[#332E29]">Đăng xuất khỏi tài khoản?</h2>
        <p id="logout-description" className="mt-3 text-sm sm:text-base leading-relaxed text-[#7A7369]">
          Bạn có chắc chắn muốn đăng xuất khỏi tài khoản hiện tại?
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} disabled={pending}
            className="px-5 py-2.5 rounded-2xl text-sm font-semibold text-[#7A7369] hover:bg-[#E2DACF]/70 disabled:opacity-50">
            Hủy
          </button>
          <button type="button" onClick={onConfirm} disabled={pending}
            className="px-5 py-2.5 rounded-2xl bg-[#D48A7A] text-white text-sm font-bold hover:bg-[#C27969] shadow-[0_6px_14px_rgba(212,138,122,0.28)] disabled:opacity-50">
            {pending ? "Đang đăng xuất..." : "Đăng xuất"}
          </button>
        </div>
      </div>
    </div>
  );
}
