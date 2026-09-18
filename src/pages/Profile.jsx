import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { apiError } from "../services/apiError";
import AuthFormField from "../components/AuthFormField";

function validateProfile(fullName, phone) {
  const errs = {};
  const name = fullName.trim();
  if (!name) { errs.fullName = "Họ tên không được để trống."; }
  else if ([...name].length > 255) { errs.fullName = "Họ tên không được vượt quá 255 ký tự."; }
  if (phone !== "" && !/^\+?[0-9]{8,15}$/.test(phone)) {
    errs.phone = "Số điện thoại cần 8–15 chữ số, có thể bắt đầu bằng dấu +.";
  }
  return errs;
}

const PROVIDER_LABEL = { LOCAL: "Email & mật khẩu", GOOGLE: "Google" };
const ROLE_LABEL = { ADMIN: "Quản trị viên", USER: "Khách hàng" };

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
    if (Object.keys(errs).length) { setFieldErrors(errs); return; }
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
    <div className="pt-28 p-6 max-w-lg mx-auto">
      <h2 className="text-center text-lg mb-6">Thông tin tài khoản</h2>

      <div className="mb-6 space-y-2 text-sm text-[#7A7369]">
        <p><span className="font-medium text-[#332E29]">Email:</span> {user.email}</p>
        <p><span className="font-medium text-[#332E29]">Vai trò:</span> {ROLE_LABEL[user.role] ?? user.role}</p>
        <p><span className="font-medium text-[#332E29]">Đăng nhập qua:</span> {PROVIDER_LABEL[user.authProvider] ?? user.authProvider}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <AuthFormField
          name="fullName"
          label="Họ tên"
          type="text"
          value={fullName}
          onChange={(e) => { setFullName(e.target.value); setSuccess(false); setFieldErrors(f => ({ ...f, fullName: undefined })); }}
          disabled={pending}
          error={fieldErrors.fullName}
        />
        <AuthFormField
          name="phone"
          label="Số điện thoại (để trống để xoá)"
          type="tel"
          value={phone}
          onChange={(e) => { setPhone(e.target.value); setSuccess(false); setFieldErrors(f => ({ ...f, phone: undefined })); }}
          disabled={pending}
          error={fieldErrors.phone}
        />

        {fieldErrors.body && <p role="alert" className="text-red-700 text-sm">{fieldErrors.body}</p>}
        {generalError && <p role="alert" className="text-red-700 text-sm">{generalError}</p>}
        {success && <p role="status" className="text-green-800 text-sm">Cập nhật thành công.</p>}

        <button
          type="submit"
          disabled={pending}
          className="w-full p-3 rounded-xl bg-[#849CA9] text-white disabled:opacity-50"
        >
          {pending ? "Đang lưu..." : "Lưu thay đổi"}
        </button>
      </form>
    </div>
  );
}
