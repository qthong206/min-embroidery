import { emailError, passwordError } from "./authValidation.js";
export function resetErrors({ email, otp, newPassword, confirmPassword }) {
  const errors = {};
  if (emailError(email)) errors.email = emailError(email);
  if (!/^\d{6}$/.test(otp)) errors.otp = "Nhập mã gồm đúng 6 chữ số.";
  if (passwordError(newPassword)) errors.newPassword = passwordError(newPassword);
  if (newPassword !== confirmPassword) errors.confirmPassword = "Mật khẩu xác nhận không khớp.";
  return errors;
}
export function recoveryMessage(error) {
  const messages = {
    OTP_INVALID_OR_EXPIRED: "Mã đặt lại mật khẩu không đúng hoặc đã hết hạn.",
    OTP_ATTEMPTS_EXCEEDED: "Mã hiện tại không còn dùng được. Hãy yêu cầu mã đặt lại mật khẩu mới.",
    AUTH_STATE_CONFLICT: "Trạng thái tài khoản không phù hợp để đặt lại mật khẩu.",
    RATE_LIMITED: "Bạn đã gửi quá nhiều yêu cầu. Vui lòng chờ rồi thử lại.",
  };
  return messages[error.code] || error.message;
}
export function createPasswordRecoveryApi(api) {
  const post = async (path, body) => (await api.post(path, body, { skipSessionHandling: true })).data;
  return {
    forgotPassword: ({ email }) => post("/auth/forgot-password", { email: email.trim() }),
    resetPassword: ({ email, otp, newPassword }) => post("/auth/reset-password", { email: email.trim(), otp, newPassword }),
  };
}
