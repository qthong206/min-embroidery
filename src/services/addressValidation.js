export function isValidAddressPhone(phone) {
  if (typeof phone !== "string") return false;
  const trimmed = phone.trim();
  if (!trimmed) return false;
  // Optional leading '+', allowed separators ' ', '-', '.', and exactly 9 to 11 digits
  return /^\+?(?:[\s.-]*\d){9,11}[\s.-]*$/.test(trimmed);
}

export function validateAddress(fields) {
  const errors = {};

  const customerName = fields.customerName ? fields.customerName.trim() : "";
  if (!customerName) {
    errors.customerName = "Tên người nhận không được để trống.";
  }

  const phone = fields.phone ? fields.phone.trim() : "";
  if (!phone) {
    errors.phone = "Số điện thoại không được để trống.";
  } else if (!isValidAddressPhone(phone)) {
    errors.phone = "Số điện thoại không hợp lệ (cần từ 9 đến 11 chữ số).";
  }

  const province = fields.province ? fields.province.trim() : "";
  if (!province) {
    errors.province = "Tỉnh/thành không được để trống.";
  }

  const ward = fields.ward ? fields.ward.trim() : "";
  if (!ward) {
    errors.ward = "Phường/xã không được để trống.";
  }

  // district is OPTIONAL: do not require it!

  return errors;
}

export function sanitizeAddressPayload(fields) {
  return {
    customerName: fields.customerName ? fields.customerName.trim() : "",
    phone: fields.phone ? fields.phone.trim() : "",
    province: fields.province ? fields.province.trim() : "",
    district: fields.district && fields.district.trim() ? fields.district.trim() : null,
    ward: fields.ward ? fields.ward.trim() : "",
    detailAddress: fields.detailAddress && fields.detailAddress.trim() ? fields.detailAddress.trim() : null,
    isDefault: Boolean(fields.isDefault),
  };
}

export function resolveCreateAddressDefaults(user, isFirstAddress = false) {
  return {
    customerName: user?.fullName ?? "",
    phone: user?.phone ?? "",
    province: "",
    district: "",
    ward: "",
    detailAddress: "",
    isDefault: Boolean(isFirstAddress),
  };
}

export function resolveEditAddressDefaults(address) {
  return {
    customerName: address?.customerName || "",
    phone: address?.phone || "",
    province: address?.province || "",
    district: address?.district || "",
    ward: address?.ward || "",
    detailAddress: address?.detailAddress || "",
    isDefault: Boolean(address?.isDefault),
  };
}
