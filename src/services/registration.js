export function emailError(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? null : "Vui lòng nhập email hợp lệ.";
}
export function passwordError(password) {
  if ([...password].length < 8 || !/\p{L}/u.test(password) || !/\p{Nd}/u.test(password))
    return "Mật khẩu cần ít nhất 8 ký tự, gồm ít nhất 1 chữ và 1 số.";
  if (new TextEncoder().encode(password).length > 72 || password.includes("\0"))
    return "Mật khẩu không được vượt 72 byte UTF-8 hoặc chứa ký tự NUL.";
  return null;
}
export function registerErrors({ fullName, email, password, confirmPassword }) {
  const errors = {};
  if (!fullName.trim() || fullName.trim().length > 255) errors.fullName = "Họ tên không được trống và tối đa 255 ký tự.";
  if (emailError(email)) errors.email = emailError(email);
  if (passwordError(password)) errors.password = passwordError(password);
  if (password !== confirmPassword) errors.confirmPassword = "Mật khẩu xác nhận không khớp.";
  return errors;
}
export function registrationMessage(error) {
  const messages = {
    EMAIL_ALREADY_REGISTERED: "Email đã được đăng ký. Bạn có thể đăng nhập.",
    EMAIL_DELIVERY_UNAVAILABLE: "Tài khoản có thể đã được tạo và đang chờ xác minh. Hãy vào Xác minh email để gửi lại mã; không cần đăng ký lại ngay.",
    OTP_INVALID_OR_EXPIRED: "Mã xác minh không đúng hoặc đã hết hạn.",
    OTP_ATTEMPTS_EXCEEDED: "Mã hiện tại không còn dùng được. Hãy gửi lại mã xác minh.",
    AUTH_STATE_CONFLICT: "Trạng thái tài khoản không còn phù hợp để xác minh. Bạn có thể thử đăng nhập.",
    RATE_LIMITED: "Bạn đã gửi quá nhiều yêu cầu. Vui lòng chờ rồi thử lại.",
  };
  return messages[error.code] || error.message;
}
export function createRegistrationApi(api) {
  const post = async (path, body) => (await api.post(path, body, { skipSessionHandling: true })).data;
  return {
    register: ({ fullName, email, password }) => post("/auth/register", { fullName: fullName.trim(), email: email.trim(), password }),
    verifyEmail: ({ email, otp }) => post("/auth/verify-email", { email: email.trim(), otp }),
    resendVerification: ({ email }) => post("/auth/resend-verification", { email: email.trim() }),
  };
}
