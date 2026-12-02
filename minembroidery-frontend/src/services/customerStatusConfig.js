export const CUSTOMER_STATUS_CONFIG = {
  PENDING_VERIFICATION: {
    label: "Chờ xác minh",
    colorClass: "bg-[#FFF3E0] text-[#E65100] border border-[#FFE0B2]",
    dotClass: "bg-[#FB8C00]",
  },
  ACTIVE: {
    label: "Đang hoạt động",
    colorClass: "bg-[#E8F5E9] text-[#2E7D32] border border-[#C8E6C9]",
    dotClass: "bg-[#4CAF50]",
  },
  DISABLED: {
    label: "Đã vô hiệu hóa",
    colorClass: "bg-[#FFEBEE] text-[#C62828] border border-[#FFCDD2]",
    dotClass: "bg-[#E53935]",
  },
};

export const CUSTOMER_STATUS_FILTER_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "ACTIVE", label: "Đang hoạt động" },
  { value: "DISABLED", label: "Đã vô hiệu hóa" },
  { value: "PENDING_VERIFICATION", label: "Chờ xác minh" },
];

export const AUTH_PROVIDER_LABEL = {
  LOCAL: "Email & mật khẩu",
  GOOGLE: "Google",
  PHONE: "Số điện thoại",
};
