/**
 * orderStatusConfig
 *
 * Mapping from backend order status strings to Vietnamese UI labels and colors.
 *
 * IMPORTANT: Only statuses documented in the backend codebase are mapped here:
 *   PENDING, PROCESSING, SHIPPING, COMPLETED, CANCELLED
 * (Source: OrderStatusUpdateRequest.java comment + Order creation code in OrderService.java)
 *
 * Status is a raw String field — no enum enforcement exists in the backend.
 * Any unrecognized status falls back to "Không xác định" to avoid silent failures.
 *
 * Do NOT add statuses that are not in the backend source.
 */

export const ORDER_STATUS_MAP = {
  PENDING: {
    label: "Chờ xác nhận",
    colorClass: "bg-[#F0E9D2] text-[#8B7355]",
    dotClass: "bg-[#C5A55A]",
  },
  PROCESSING: {
    label: "Đang xử lý",
    colorClass: "bg-[#D6E8F2] text-[#3A6880]",
    dotClass: "bg-[#5A9ABC]",
  },
  SHIPPING: {
    label: "Đang giao hàng",
    colorClass: "bg-[#DDE8F5] text-[#2B5590]",
    dotClass: "bg-[#4A7FD4]",
  },
  COMPLETED: {
    label: "Hoàn tất",
    colorClass: "bg-[#849CA9]/15 text-[#4A6F7A]",
    dotClass: "bg-[#849CA9]",
  },
  CANCELLED: {
    label: "Đã hủy",
    colorClass: "bg-[#F2DADA] text-[#8B3A3A]",
    dotClass: "bg-[#D48A7A]",
  },
};

export const FALLBACK_STATUS = {
  label: "Không xác định",
  colorClass: "bg-[#EBE7E0] text-[#A39B8F]",
  dotClass: "bg-[#C8C0B5]",
};

export function getStatusConfig(status) {
  if (!status) return FALLBACK_STATUS;
  return ORDER_STATUS_MAP[String(status).toUpperCase()] || FALLBACK_STATUS;
}

export const PAYMENT_STATUS_MAP = {
  UNKNOWN: {
    label: "Chưa rõ thanh toán",
    colorClass: "bg-[#EBE7E0] text-[#7A7369]",
    dotClass: "bg-[#A39B8F]",
  },
  UNCONFIRMED: {
    label: "Chưa xác nhận thanh toán",
    colorClass: "bg-[#F0E9D2] text-[#8B7355]",
    dotClass: "bg-[#C5A55A]",
  },
  PAID: {
    label: "Đã thanh toán",
    colorClass: "bg-[#D9ECD9] text-[#3A6B3A]",
    dotClass: "bg-[#5A9E5A]",
  },
};

export const FALLBACK_PAYMENT_STATUS = {
  label: "Không xác định",
  colorClass: "bg-[#EBE7E0] text-[#A39B8F]",
  dotClass: "bg-[#C8C0B5]",
};

export function getPaymentStatusConfig(status) {
  if (!status) return FALLBACK_PAYMENT_STATUS;
  return PAYMENT_STATUS_MAP[String(status).toUpperCase()] || FALLBACK_PAYMENT_STATUS;
}

export const SHIPPING_STATUS_MAP = {
  CREATED: { label: "Đã tạo vận đơn", colorClass: "bg-[#EBE7E0] text-[#7A7369]", dotClass: "bg-[#A39B8F]" },
  PICKING: { label: "Đang lấy hàng", colorClass: "bg-[#F0E9D2] text-[#8B7355]", dotClass: "bg-[#C5A55A]" },
  IN_TRANSIT: { label: "Đang vận chuyển", colorClass: "bg-[#DDE8F5] text-[#2B5590]", dotClass: "bg-[#4A7FD4]" },
  DELIVERED: { label: "Đã giao hàng", colorClass: "bg-[#D9ECD9] text-[#3A6B3A]", dotClass: "bg-[#5A9E5A]" },
  FAILED: { label: "Giao hàng thất bại", colorClass: "bg-[#F2DADA] text-[#8B3A3A]", dotClass: "bg-[#D48A7A]" },
  CANCELLED: { label: "Vận đơn đã hủy", colorClass: "bg-[#F2DADA] text-[#8B3A3A]", dotClass: "bg-[#D48A7A]" },
  UNKNOWN: { label: "Chưa xác định", colorClass: "bg-[#EBE7E0] text-[#7A7369]", dotClass: "bg-[#A39B8F]" },
};

export function getShippingStatusConfig(status) {
  if (!status) return SHIPPING_STATUS_MAP.UNKNOWN;
  return SHIPPING_STATUS_MAP[String(status).toUpperCase()] || SHIPPING_STATUS_MAP.UNKNOWN;
}

/**
 * Check if an order is eligible for customer self-cancellation.
 * Rule: only PENDING + UNCONFIRMED orders can be cancelled by customers.
 */
export function canCustomerCancelOrder(order) {
  if (!order || typeof order.status !== "string") return false;
  return order.status.toUpperCase() === "PENDING"
    && String(order.paymentStatus || "").toUpperCase() === "UNCONFIRMED";
}

export const ADMIN_ALLOWED_TRANSITIONS = {
  PENDING: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPING", "CANCELLED"],
  SHIPPING: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

/**
 * Get valid next states that an ADMIN can transition an order to.
 * Exactly maps backend state machine rules.
 */
export function getAllowedAdminTransitions(orderOrStatus) {
  const order = typeof orderOrStatus === "object" && orderOrStatus !== null
    ? orderOrStatus
    : { status: orderOrStatus };
  if (!order.status || typeof order.status !== "string") return [];
  const transitions = ADMIN_ALLOWED_TRANSITIONS[order.status.toUpperCase()] || [];
  if (String(order.paymentMethod).toUpperCase() === "VIETQR"
      && String(order.paymentStatus).toUpperCase() !== "PAID") {
    return transitions.filter((status) => status !== "PROCESSING");
  }
  return transitions;
}

/**
 * Standard filter options for Admin Orders UI.
 * Contains empty string for "Tất cả" plus the 5 fulfillment statuses.
 */
export const ADMIN_STATUS_FILTER_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "PENDING", label: "Chờ xác nhận" },
  { value: "PROCESSING", label: "Đang xử lý" },
  { value: "SHIPPING", label: "Đang giao" },
  { value: "COMPLETED", label: "Hoàn tất" },
  { value: "CANCELLED", label: "Đã hủy" },
];
