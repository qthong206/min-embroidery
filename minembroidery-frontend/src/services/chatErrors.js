const unavailable = "Trợ lý đang tạm thời không khả dụng. Vui lòng thử lại sau.";

export class ChatResponseError extends Error {
  constructor(kind = "send") {
    super(kind === "history" ? "Chưa thể tải hội thoại. Vui lòng thử lại." : "Trợ lý chưa trả lời được. Vui lòng thử lại.");
    this.name = "ChatResponseError";
    this.code = "CHAT_RESPONSE_INVALID";
  }
}

export function chatErrorMessage(failure) {
  if (failure instanceof ChatResponseError) return failure.message;
  const code = failure?.response?.data?.code;
  const status = failure?.response?.status;
  if (code === "CHAT_SENSITIVE_CONTENT") return "Vui lòng không gửi thông tin cá nhân hoặc bảo mật trong chat.";
  if (code === "CHAT_MESSAGE_INVALID") return "Vui lòng nhập tin nhắn không quá 500 ký tự.";
  if (code === "CHAT_RATE_LIMITED" || status === 429) return "Bạn gửi tin nhắn quá nhanh. Vui lòng thử lại sau.";
  if (status === 400) return "Tin nhắn chưa hợp lệ. Vui lòng kiểm tra và thử lại.";
  return unavailable;
}
