import { apiError } from "./apiError.js";

export function googleError(cause) {
  const safe = cause?.response
    ? apiError(cause)
    : {
        status: 0,
        code: cause?.code || "GOOGLE_SIGN_IN_FAILED",

        // Raw Firebase/JS error messages are not safe for UI display.
        // The final message is remapped below from the safe messages map.
        message: "",

        fieldErrors: {},
        retryAfter: null,
      };

  const messages = {
    "auth/popup-closed-by-user":
      "Đã đóng cửa sổ Google. Bạn có thể thử lại khi sẵn sàng.",

    "auth/cancelled-popup-request":
      "Yêu cầu Google đã được hủy. Bạn có thể thử lại.",

    "auth/popup-blocked":
      "Trình duyệt đã chặn cửa sổ Google. Hãy cho phép popup rồi thử lại.",

    "auth/unauthorized-domain":
      "Đăng nhập Google chưa được cấu hình cho địa chỉ truy cập này.",

    "auth/network-request-failed":
      "Không thể kết nối Google. Vui lòng thử lại.",

    "auth/operation-not-allowed":
      "Đăng nhập Google hiện chưa được bật.",

    FIREBASE_TOKEN_INVALID:
      "Thông tin đăng nhập Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",

    AUTH_PROVIDER_NOT_ALLOWED:
      "Phương thức đăng nhập này không được hỗ trợ.",

    EMAIL_NOT_VERIFIED:
      "Email Google chưa được xác minh hoặc chưa đủ điều kiện đăng nhập.",

    ACCOUNT_DISABLED:
      "Tài khoản đã bị khóa.",

    ACCOUNT_EMAIL_CONFLICT:
      "Email đã thuộc tài khoản khác. Hãy thử đăng nhập bằng email và mật khẩu; tài khoản không được tự liên kết.",

    ACCOUNT_IDENTITY_REVIEW_REQUIRED:
      "Thông tin tài khoản cần được kiểm tra trước khi đăng nhập Google.",

    IDENTITY_PROVIDER_UNAVAILABLE:
      "Dịch vụ xác minh Google tạm không khả dụng. Vui lòng thử lại.",
  };

  return {
    ...safe,
    source: "google",

    cancelled: [
      "auth/popup-closed-by-user",
      "auth/cancelled-popup-request",
    ].includes(safe.code),

    message:
      messages[safe.code] ||
      safe.message ||
      "Không thể đăng nhập Google. Vui lòng thử lại.",
  };
}

export function prepareGoogleAccountSelection({ provider, persist }) {
  // Firebase sign-out does not end the browser's Google session. Force the
  // chooser so a new login never silently reuses the previously selected account.
  provider.setCustomParameters({ prompt: "select_account" });
  return persist();
}

// Dependency injection keeps SDK tokens out of app state
// and allows offline tests.
export function createGoogleIdentity({
  prepare,
  popup,
  signOut,
}) {
  return {
    async signIn() {
      await prepare();

      const result = await popup();

      return result.user.getIdToken();
    },

    signOut,
  };
}

export function createGoogleApi(api) {
  return {
    async firebaseLogin({ idToken }) {
      const data = (
        await api.post(
          "/auth/firebase-login",
          { idToken },
          { skipSessionHandling: true }
        )
      ).data;

      return {
        ...data,
        accessToken: data?.accessToken ?? data?.token,
      };
    },
  };
}
