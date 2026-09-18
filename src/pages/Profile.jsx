import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiError } from "../services/apiError";
import AuthFormField from "../components/AuthFormField";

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

const PROVIDER_LABEL = { LOCAL: "Email & mật khẩu", GOOGLE: "Google" };
const ROLE_LABEL = { ADMIN: "Quản trị viên", USER: "Khách hàng" };

export default function Profile() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState(null);
  const [success, setSuccess] = useState(false);

  if (!user) return null;

  const initials = user.fullName
    ? user.fullName.split(" ").map((w) => w[0]).slice(-2).join("").toUpperCase()
    : "?";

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
    <div className="min-h-screen bg-[#EBE7E0] pt-28 pb-16 px-4 sm:px-6 flex flex-col items-center justify-center animate-fadeIn">
      <div className="w-full max-w-xl">
        <button
          onClick={() => navigate("/")}
          className="text-xs uppercase tracking-widest text-[#A39B8F] hover:text-[#849CA9] transition-colors font-bold mb-6 flex items-center gap-2"
        >
          <span>‹</span> Quay lại không gian trưng bày
        </button>

        <div className="w-full bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9] rounded-[2.5rem] p-[16px] shadow-[12px_16px_45px_rgba(135,125,110,0.2),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)]">
          <div className="w-full bg-[#ECE8E1] rounded-[2.2rem] p-6 sm:p-8 shadow-[inset_15px_15px_30px_rgba(125,115,100,0.35),_inset_-3px_-3px_12px_rgba(255,255,255,0.9)]">
            <div className="text-center mb-6">
              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#332E29]">
                Hồ sơ tài khoản
              </h1>
              <p className="text-xs text-[#7A7369] mt-1">
                Quản lý thông tin cá nhân và phương thức liên hệ
              </p>
            </div>

            {/* User Identity Card */}
            <div className="flex items-center gap-4 p-4 bg-[#EBE7E0] rounded-2xl shadow-[inset_2px_2px_6px_rgba(135,125,110,0.12),inset_-2px_-2px_6px_rgba(255,255,255,0.7)] mb-6">
              {user.avatar ? (
                <img
                  src={user.avatar}
                  alt="avatar"
                  className="w-14 h-14 rounded-full object-cover shadow-md flex-shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#849CA9] to-[#70A1B7] flex items-center justify-center text-white text-lg font-bold shadow-md flex-shrink-0 font-mono">
                  {initials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-serif font-bold text-[#332E29] text-base truncate">
                  {user.fullName || "Khách hàng"}
                </p>
                <p className="text-xs text-[#A39B8F] font-mono truncate mt-0.5">{user.email}</p>
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-[#849CA9]/15 text-[#4A7A8A] px-2.5 py-0.5 rounded-lg">
                    {ROLE_LABEL[user.role] ?? user.role}
                  </span>
                  <span className="text-[10px] font-medium text-[#7A7369] bg-[#DED9D0]/50 px-2.5 py-0.5 rounded-lg">
                    {PROVIDER_LABEL[user.authProvider] ?? user.authProvider}
                  </span>
                </div>
              </div>
            </div>

            {/* Address Management Navigation */}
            <div className="mb-6">
              <button
                type="button"
                onClick={() => navigate("/addresses")}
                className="w-full p-4 bg-[#EBE7E0] hover:bg-[#E5DFD5] rounded-2xl shadow-[inset_2px_2px_6px_rgba(135,125,110,0.12),inset_-2px_-2px_6px_rgba(255,255,255,0.7)] transition-all flex items-center justify-between group text-left border border-transparent hover:border-[#849CA9]/30"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#849CA9]/15 text-[#849CA9] flex items-center justify-center text-lg flex-shrink-0 shadow-sm">
                    📍
                  </div>
                  <div>
                    <p className="font-serif font-bold text-[#332E29] text-sm group-hover:text-[#849CA9] transition-colors">
                      Sổ địa chỉ giao hàng
                    </p>
                    <p className="text-[11px] text-[#7A7369] mt-0.5">
                      Quản lý danh sách địa chỉ nhận hàng và địa chỉ mặc định
                    </p>
                  </div>
                </div>
                <span className="text-[#A39B8F] group-hover:text-[#849CA9] group-hover:translate-x-1 transition-all text-sm font-bold pl-2">
                  ›
                </span>
              </button>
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
                <p className="text-[10px] text-[#A39B8F] pl-1">Email liên kết không thể thay đổi.</p>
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
    </div>
  );
}
