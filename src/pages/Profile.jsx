import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { apiError } from "../services/apiError";
import AuthFormField from "../components/AuthFormField";
import AccountCenterShell from "../components/AccountCenterShell";

function validateProfile(fullName, phone) {
  const errs = {};
  const name = fullName.trim();
  if (!name) {
    errs.fullName = "Họ tên không được để trống.";
  } else if ([...name].length > 255) {
    errs.fullName = "Họ tên không được vượt quá 255 ký tự.";
  }
  if (phone !== "" && !/^\+?[0-9]{8,15}$/.test(phone)) {
    errs.phone = "Số điện thoại cần 8–15 chữ số, có thể bắt đầu bằng dấu +.";
  }
  return errs;
}

export default function Profile() {
  const { user, updateUser } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState(null);
  const [success, setSuccess] = useState(false);

  if (!user) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGeneralError(null);
    setSuccess(false);

    const errs = validateProfile(fullName, phone);
    if (Object.keys(errs).length) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setPending(true);

    const payload = { fullName: fullName.trim() };
    payload.phone = phone.trim() === "" ? null : phone.trim();

    try {
      await updateUser(payload);
      setSuccess(true);
    } catch (cause) {
      const safe = apiError(cause);
      if (safe.fieldErrors && Object.keys(safe.fieldErrors).length) {
        setFieldErrors(safe.fieldErrors);
      } else {
        setGeneralError(safe.message);
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <AccountCenterShell>
      <div className="w-full">
        <div className="w-full bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9] rounded-[2.5rem] p-[16px] shadow-[12px_16px_45px_rgba(135,125,110,0.2),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)]">
          <div className="w-full bg-[#ECE8E1] rounded-[2.2rem] p-6 sm:p-8 shadow-[inset_15px_15px_30px_rgba(125,115,100,0.35),_inset_-3px_-3px_12px_rgba(255,255,255,0.9)]">
            <div className="text-center mb-6">
              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#332E29]">
                Hồ sơ tài khoản
              </h1>
              <p className="text-sm text-[#7A7369] mt-1">
                Quản lý thông tin cá nhân và phương thức liên hệ
              </p>
            </div>

            {/* Profile Form */}
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5 text-left">
                <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A7369] pl-1">
                  Email đăng nhập
                </label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full bg-[#E9E4DB] rounded-2xl px-4 py-3 text-sm text-[#7A7369] opacity-75 cursor-not-allowed shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] border border-transparent font-mono"
                />
                <p className="text-sm text-[#7A7369] pl-1">Email đăng nhập không thể thay đổi.</p>
              </div>

              <AuthFormField
                name="fullName"
                label="Họ và tên"
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setSuccess(false);
                  setFieldErrors((f) => ({ ...f, fullName: undefined }));
                }}
                disabled={pending}
                error={fieldErrors.fullName}
              />

              <AuthFormField
                name="phone"
                label="Số điện thoại liên hệ"
                type="tel"
                placeholder="Ví dụ: 0901234567 (để trống để xóa)"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setSuccess(false);
                  setFieldErrors((f) => ({ ...f, phone: undefined }));
                }}
                disabled={pending}
                error={fieldErrors.phone}
              />

              {fieldErrors.body && (
                <p role="alert" className="text-xs text-[#A05A4A] bg-[#D48A7A]/15 border border-[#D48A7A]/30 px-4 py-2.5 rounded-2xl text-center font-medium">
                  {fieldErrors.body}
                </p>
              )}
              {generalError && (
                <p role="alert" className="text-xs text-[#A05A4A] bg-[#D48A7A]/15 border border-[#D48A7A]/30 px-4 py-2.5 rounded-2xl text-center font-medium">
                  {generalError}
                </p>
              )}
              {success && (
                <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-2xl text-center font-medium">
                  Cập nhật thông tin thành công.
                </p>
              )}

              <button
                type="submit"
                disabled={pending}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-sm font-bold uppercase tracking-wider shadow-[0_8px_18px_rgba(132,156,169,0.35)] active:translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2"
              >
                {pending ? "Đang lưu thay đổi..." : "Lưu thay đổi"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </AccountCenterShell>
  );
}
