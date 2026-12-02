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
