import test from "node:test";
import assert from "node:assert/strict";
import { createAddressService } from "../src/services/createAddressService.js";
import { apiError } from "../src/services/apiError.js";
import {
  validateAddress,
  sanitizeAddressPayload,
  resolveCreateAddressDefaults,
  resolveEditAddressDefaults,
  isValidAddressPhone,
} from "../src/services/addressValidation.js";
import { safeReturnTo } from "../src/services/safeReturnTo.js";

function createMockApi() {
  const calls = [];
  return {
    calls,
    get: async (url, config) => {
      calls.push({ method: "GET", url, config });
      return { data: [] };
    },
    post: async (url, body, config) => {
      calls.push({ method: "POST", url, body, config });
      return { data: { id: 1, ...body } };
    },
    put: async (url, body, config) => {
      calls.push({ method: "PUT", url, body, config });
      return { data: { id: 1, ...body } };
    },
    delete: async (url, config) => {
      calls.push({ method: "DELETE", url, config });
      return { data: null };
    },
  };
}

// 1. Load danh sách địa chỉ
test("1. getMyAddresses calls GET /addresses and returns list", async () => {
  const mockApi = createMockApi();
  const addressList = [
    { id: 1, customerName: "Nguyễn Văn A", phone: "0901234567", province: "Hà Nội", district: "Cầu Giấy", ward: "Dịch Vọng", isDefault: true },
    { id: 2, customerName: "Nguyễn Văn B", phone: "0909876543", province: "Đà Nẵng", district: null, ward: "Hải Châu I", isDefault: false },
  ];
  mockApi.get = async (url) => {
    mockApi.calls.push({ method: "GET", url });
    return { data: addressList };
  };

  const service = createAddressService(mockApi);
  const result = await service.getMyAddresses();

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].method, "GET");
  assert.equal(mockApi.calls[0].url, "/addresses");
  assert.equal(result.length, 2);
  assert.equal(result[0].customerName, "Nguyễn Văn A");
});

// 2. Empty state
test("2. getMyAddresses handles empty list correctly", async () => {
  const mockApi = createMockApi();
  const service = createAddressService(mockApi);
  const result = await service.getMyAddresses();

  assert.equal(mockApi.calls.length, 1);
  assert.deepEqual(result, []);
});

// 3. Tạo địa chỉ gửi đúng payload
test("3. createAddress sends POST /addresses with sanitized payload", async () => {
  const mockApi = createMockApi();
  const service = createAddressService(mockApi);

  const rawInput = {
    customerName: "  Trần Thị B  ",
    phone: " 0912345678 ",
    province: " TP. Hồ Chí Minh ",
    district: " Quận 1 ",
    ward: " Bến Nghé ",
    detailAddress: " 123 Lê Lợi ",
    isDefault: true,
  };
  const payload = sanitizeAddressPayload(rawInput);
  await service.createAddress(payload);

  assert.equal(mockApi.calls.length, 1);
  assert.deepEqual(mockApi.calls[0], {
    method: "POST",
    url: "/addresses",
    body: {
      customerName: "Trần Thị B",
      phone: "0912345678",
      province: "TP. Hồ Chí Minh",
      district: "Quận 1",
      ward: "Bến Nghé",
      detailAddress: "123 Lê Lợi",
      isDefault: true,
    },
    config: undefined,
  });
});

// 4. District có thể bỏ trống (2-level administrative address support)
test("4. sanitizeAddressPayload allows empty/null district without validation errors", () => {
  const inputWithoutDistrict = {
    customerName: "Lê Văn C",
    phone: "0987654321",
    province: "Đà Nẵng",
    district: "",
    ward: "Phường Hải Châu I",
    detailAddress: "456 Bạch Đằng",
    isDefault: false,
  };

  const errors = validateAddress(inputWithoutDistrict);
  assert.equal(Object.keys(errors).length, 0, "Empty district must not cause validation errors");

  const sanitized = sanitizeAddressPayload(inputWithoutDistrict);
  assert.equal(sanitized.district, null, "Blank district should be sanitized to null");
  assert.equal(sanitized.province, "Đà Nẵng");
  assert.equal(sanitized.ward, "Phường Hải Châu I");
});

// 5. Sửa địa chỉ gửi đúng payload
test("5. updateAddress sends PUT /addresses/:id with updated payload", async () => {
  const mockApi = createMockApi();
  const service = createAddressService(mockApi);

  const payload = {
    customerName: "Trần Văn Sửa",
    phone: "0911223344",
    province: "Hà Nội",
    district: null,
    ward: "Hàng Bông",
    detailAddress: "99 Tràng Thi",
    isDefault: false,
  };
  await service.updateAddress(42, payload);

  assert.equal(mockApi.calls.length, 1);
  assert.deepEqual(mockApi.calls[0], {
    method: "PUT",
    url: "/addresses/42",
    body: payload,
    config: undefined,
  });
});

// 6. Xóa đúng id
test("6. deleteAddress sends DELETE /addresses/:id", async () => {
  const mockApi = createMockApi();
  const service = createAddressService(mockApi);

  await service.deleteAddress(99);

  assert.equal(mockApi.calls.length, 1);
  assert.deepEqual(mockApi.calls[0], {
    method: "DELETE",
    url: "/addresses/99",
    config: undefined,
  });
});

// 7. Set default gọi đúng endpoint
test("7. setDefaultAddress sends PUT /addresses/:id/set-default", async () => {
  const mockApi = createMockApi();
  const service = createAddressService(mockApi);

  await service.setDefaultAddress(105);

  assert.equal(mockApi.calls.length, 1);
  assert.deepEqual(mockApi.calls[0], {
    method: "PUT",
    url: "/addresses/105/set-default",
    body: undefined,
    config: undefined,
  });
});

// 8. Backend error được normalize bằng apiError
test("8. backend error is normalized safely by apiError", () => {
  const mockHttpError = {
    response: {
      status: 400,
      data: {
        code: "VALIDATION_ERROR",
        message: "Dữ liệu không hợp lệ.",
        fieldErrors: {
          phone: "Số điện thoại không được để trống",
          province: "Tỉnh/thành không được để trống",
        },
      },
    },
  };

  const parsed = apiError(mockHttpError);
  assert.equal(parsed.status, 400);
  assert.equal(parsed.code, "VALIDATION_ERROR");
  assert.equal(parsed.message, "Dữ liệu không hợp lệ.");
  assert.deepEqual(parsed.fieldErrors, {
    phone: "Số điện thoại không được để trống",
    province: "Tỉnh/thành không được để trống",
  });
});

// 9. Unauthenticated redirect & safeReturnTo handles /addresses
test("9. safeReturnTo allows /addresses for redirect after login", () => {
  assert.equal(safeReturnTo("/addresses"), "/addresses");
  assert.equal(safeReturnTo("/addresses?filter=active"), "/addresses?filter=active");
  assert.equal(safeReturnTo("https://attacker.com/addresses"), "/");
  assert.equal(safeReturnTo("//malicious"), "/");
});

// 10. Client phone validation: rejects '1' and too short, accepts valid formats
test("10. phone validation rejects '1' and too-short numbers", () => {
  assert.equal(isValidAddressPhone("1"), false);
  assert.equal(isValidAddressPhone("12345"), false);
  assert.equal(isValidAddressPhone("12345678"), false); // 8 digits (below 9)
  assert.equal(isValidAddressPhone("abc"), false);
  assert.equal(isValidAddressPhone("0901abc567"), false);
  assert.equal(isValidAddressPhone("++84901234567"), false);

  const error1 = validateAddress({
    customerName: "A",
    phone: "1",
    province: "HN",
    ward: "W",
  });
  assert.ok(error1.phone, "Phone '1' must be rejected");

  const errorShort = validateAddress({
    customerName: "A",
    phone: "12345",
    province: "HN",
    ward: "W",
  });
  assert.ok(errorShort.phone, "Phone '12345' must be rejected");
});

test("11. phone validation accepts valid numbers and formats with +84, spaces, dashes, dots", () => {
  assert.equal(isValidAddressPhone("0901234567"), true);
  assert.equal(isValidAddressPhone("+84901234567"), true);
  assert.equal(isValidAddressPhone("+84 901 234 567"), true);
  assert.equal(isValidAddressPhone("0901-234-567"), true);
  assert.equal(isValidAddressPhone("024.3822.1234"), true);

  for (const phone of ["0912345678", "+84901234567", "+84 901 234 567", "0901-234-567", "024.3822.1234"]) {
    const validResult = validateAddress({
      customerName: "Nguyễn Văn A",
      phone,
      province: "Hà Nội",
      ward: "Dịch Vọng",
    });
    assert.equal(validResult.phone, undefined, `Phone '${phone}' should be valid`);
  }
});

// 12. Prefill create form from current user profile
test("12. create form prefills fullName and phone from current user", () => {
  const user = { fullName: "Nguyễn Văn A", phone: "0901234567" };
  const defaults = resolveCreateAddressDefaults(user, false);
  assert.equal(defaults.customerName, "Nguyễn Văn A");
  assert.equal(defaults.phone, "0901234567");
  assert.equal(defaults.isDefault, false);
});

test("13. profile without phone results in empty phone in create form defaults", () => {
  const user = { fullName: "Nguyễn Văn B", phone: null };
  const defaults = resolveCreateAddressDefaults(user, false);
  assert.equal(defaults.customerName, "Nguyễn Văn B");
  assert.equal(defaults.phone, "");
});

test("14. profile without fullName results in empty customerName in create form defaults", () => {
  const user = { fullName: null, phone: "0912345678" };
  const defaults = resolveCreateAddressDefaults(user, false);
  assert.equal(defaults.customerName, "");
  assert.equal(defaults.phone, "0912345678");
});

test("15. null user results in empty defaults for create form", () => {
  const defaults = resolveCreateAddressDefaults(null, true);
  assert.equal(defaults.customerName, "");
  assert.equal(defaults.phone, "");
  assert.equal(defaults.isDefault, true);
});

// 16. Edit address uses address values, not profile
test("16. edit address uses customerName and phone of the Address itself, never profile", () => {
  const addressToEdit = {
    id: 10,
    customerName: "Người Nhận Cũ",
    phone: "0987654321",
    province: "Hà Nội",
    district: "Cầu Giấy",
    ward: "Dịch Vọng",
    detailAddress: "123 Cầu Giấy",
    isDefault: true,
  };

  const defaults = resolveEditAddressDefaults(addressToEdit);
  assert.equal(defaults.customerName, "Người Nhận Cũ");
  assert.equal(defaults.phone, "0987654321");
  assert.equal(defaults.province, "Hà Nội");
  assert.equal(defaults.district, "Cầu Giấy");
  assert.equal(defaults.ward, "Dịch Vọng");
  assert.equal(defaults.detailAddress, "123 Cầu Giấy");
  assert.equal(defaults.isDefault, true);
});
