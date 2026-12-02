export function apiError(error) {
  const data = error?.response?.data;
  const status = error?.response?.status || 0;
  const header = error?.response?.headers?.["retry-after"];
  const seconds = header == null ? null : Number(header);
  const retryAfter = Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
  // Never expose raw exception messages/config to UI or logs.
  return {
    status, code: typeof data?.code === "string" ? data.code : status ? "HTTP_ERROR" : "NETWORK_ERROR",
    message: status >= 500 ? "Hệ thống tạm thời không khả dụng. Vui lòng thử lại."
      : typeof data?.message === "string" ? data.message : status ? "Không thể thực hiện yêu cầu. Vui lòng thử lại." : "Không thể kết nối. Vui lòng thử lại.",
    fieldErrors: data?.fieldErrors && typeof data.fieldErrors === "object" ? data.fieldErrors : {},
    retryAfter,
  };
}

export function isCurrentSession401(error, revision) {
  const config = error.config;
  return error.response?.status === 401 && !config?.skipSessionHandling && !!config?.authHadToken
    && config.authRevision === revision;
}
