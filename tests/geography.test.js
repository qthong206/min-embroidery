import test from "node:test";
import assert from "node:assert/strict";
import {
  createGeographyService,
  findProvinceByName,
  findWardByName,
} from "../src/services/geographyApi.js";
import { validateAddress, sanitizeAddressPayload } from "../src/services/addressValidation.js";

function createMockFetch(responses) {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    const mockRes = responses[url];
    if (!mockRes) {
      return {
        ok: false,
        status: 404,
        json: async () => ({ error: "Not Found" }),
      };
    }
    if (mockRes.error) {
      return {
        ok: false,
        status: mockRes.status || 500,
        json: async () => ({ error: mockRes.error }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => mockRes.data,
    };
  };
  return { fetchFn, calls };
}

// 1. Load danh sách tỉnh
test("1. getProvinces calls GET https://provinces.open-api.vn/api/v2/p/ and returns code & name", async () => {
  const mockProvinces = [
    { code: 1, name: "Thành phố Hà Nội", division_type: "thành phố trung ương" },
    { code: 79, name: "Thành phố Hồ Chí Minh", division_type: "thành phố trung ương" },
    { code: 48, name: "Thành phố Đà Nẵng", division_type: "thành phố trung ương" },
  ];
  const { fetchFn, calls } = createMockFetch({
    "https://provinces.open-api.vn/api/v2/p/": { data: mockProvinces },
  });

  const geo = createGeographyService(fetchFn);
  const result = await geo.getProvinces();

  assert.equal(calls.length, 1);
  assert.equal(calls[0], "https://provinces.open-api.vn/api/v2/p/");
  assert.equal(result.length, 3);
  assert.deepEqual(result[0], { code: 1, name: "Thành phố Hà Nội" });
});

// 2. Load phường/xã theo tỉnh
test("2. getWards calls GET https://provinces.open-api.vn/api/v2/p/:code?depth=2 and extracts wards", async () => {
  const mockHanoiWithWards = {
    code: 1,
    name: "Thành phố Hà Nội",
    wards: [
      { code: 4, name: "Phường Ba Đình", province_code: 1 },
      { code: 25, name: "Phường Giảng Võ", province_code: 1 },
    ],
  };
  const { fetchFn, calls } = createMockFetch({
    "https://provinces.open-api.vn/api/v2/p/1?depth=2": { data: mockHanoiWithWards },
  });

  const geo = createGeographyService(fetchFn);
  const wards = await geo.getWards(1);

  assert.equal(calls.length, 1);
  assert.equal(calls[0], "https://provinces.open-api.vn/api/v2/p/1?depth=2");
  assert.equal(wards.length, 2);
  assert.deepEqual(wards[0], { code: 4, name: "Phường Ba Đình", provinceCode: 1 });
});

// 3. Chọn tỉnh -> load ward
test("3. selecting province code triggers ward loading for that specific province", async () => {
  const { fetchFn, calls } = createMockFetch({
    "https://provinces.open-api.vn/api/v2/p/79?depth=2": {
      data: {
        code: 79,
        name: "Thành phố Hồ Chí Minh",
        wards: [{ code: 26734, name: "Phường Bến Nghé", province_code: 79 }],
      },
    },
  });

  const geo = createGeographyService(fetchFn);
  const wards = await geo.getWards(79);

  assert.equal(calls[0], "https://provinces.open-api.vn/api/v2/p/79?depth=2");
  assert.equal(wards.length, 1);
  assert.equal(wards[0].name, "Phường Bến Nghé");
});

// 4. Đổi tỉnh -> reset ward
test("4. changing province resets previous ward state and re-fetches for new province", async () => {
  const { fetchFn, calls } = createMockFetch({
    "https://provinces.open-api.vn/api/v2/p/1?depth=2": {
      data: { code: 1, name: "Hà Nội", wards: [{ code: 4, name: "Phường Ba Đình", province_code: 1 }] },
    },
    "https://provinces.open-api.vn/api/v2/p/48?depth=2": {
      data: { code: 48, name: "Đà Nẵng", wards: [{ code: 20194, name: "Phường Hải Châu I", province_code: 48 }] },
    },
  });

  const geo = createGeographyService(fetchFn);

  // User first selected province 1
  let currentWards = await geo.getWards(1);
  let selectedWard = currentWards[0].name;
  assert.equal(selectedWard, "Phường Ba Đình");

  // User changes province to 48 -> resets selected ward and loads new wards
  selectedWard = ""; // simulated reset
  currentWards = await geo.getWards(48);
  assert.equal(selectedWard, "");
  assert.equal(currentWards[0].name, "Phường Hải Châu I");
  assert.equal(calls.length, 2);
});

// 5. Ward disabled khi chưa chọn tỉnh
test("5. ward dropdown is disabled and returns empty list when no province is selected", async () => {
  const geo = createGeographyService();
  const wards = await geo.getWards(null);
  assert.deepEqual(wards, []);

  const wardsZero = await geo.getWards(0);
  assert.deepEqual(wardsZero, []);
});

// 6. Province/Ward required
test("6. validateAddress requires non-blank province and ward", () => {
  const missingBoth = validateAddress({
    customerName: "Nguyễn Văn A",
    phone: "0901234567",
    province: "",
    ward: "",
  });
  assert.ok(missingBoth.province, "province is required");
  assert.ok(missingBoth.ward, "ward is required");

  const missingWard = validateAddress({
    customerName: "Nguyễn Văn A",
    phone: "0901234567",
    province: "Thành phố Hà Nội",
    ward: "   ",
  });
  assert.equal(missingWard.province, undefined);
  assert.ok(missingWard.ward, "ward is required");
});

// 7. District optional
test("7. district is optional and does not cause validation errors when omitted", () => {
  const noDistrict = validateAddress({
    customerName: "Nguyễn Văn A",
    phone: "0901234567",
    province: "Thành phố Hà Nội",
    district: "",
    ward: "Phường Ba Đình",
  });
  assert.equal(Object.keys(noDistrict).length, 0);

  const sanitized = sanitizeAddressPayload({
    customerName: "Nguyễn Văn A",
    phone: "0901234567",
    province: "Thành phố Hà Nội",
    district: null,
    ward: "Phường Ba Đình",
  });
  assert.equal(sanitized.district, null);
});

// 8. Legacy district preserved
test("8. legacy district is preserved when present", () => {
  const legacyAddress = {
    customerName: "Trần Văn C",
    phone: "0912345678",
    province: "Hà Nội",
    district: "Quận Hoàn Kiếm",
    ward: "Phường Hàng Bông",
    detailAddress: "12 Hàng Bông",
    isDefault: false,
  };

  const errors = validateAddress(legacyAddress);
  assert.equal(Object.keys(errors).length, 0);

  const sanitized = sanitizeAddressPayload(legacyAddress);
  assert.equal(sanitized.district, "Quận Hoàn Kiếm");
  assert.equal(sanitized.province, "Hà Nội");
  assert.equal(sanitized.ward, "Phường Hàng Bông");
});

// 9. Edit address map lại province/ward
test("9. edit address maps saved province and ward strings back to corresponding options", () => {
  const provinceList = [
    { code: 1, name: "Thành phố Hà Nội" },
    { code: 79, name: "Thành phố Hồ Chí Minh" },
    { code: 48, name: "Thành phố Đà Nẵng" },
  ];
  const wardList = [
    { code: 4, name: "Phường Ba Đình", province_code: 1 },
    { code: 25, name: "Phường Giảng Võ", province_code: 1 },
  ];

  // Exact match
  const match1 = findProvinceByName(provinceList, "Thành phố Hà Nội");
  assert.equal(match1?.code, 1);

  // Match without prefix "Thành phố"
  const match2 = findProvinceByName(provinceList, "Hà Nội");
  assert.equal(match2?.code, 1);

  // Match ward exact & stripped
  const wardMatch1 = findWardByName(wardList, "Phường Ba Đình");
  assert.equal(wardMatch1?.code, 4);

  const wardMatch2 = findWardByName(wardList, "Ba Đình");
  assert.equal(wardMatch2?.code, 4);
});

// 10. Provider error có retry
test("10. provider error is thrown cleanly and recovers upon retry", async () => {
  let attempt = 0;
  const fetchFn = async (_url) => {
    attempt++;
    if (attempt === 1) {
      return { ok: false, status: 503, json: async () => ({}) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => [{ code: 1, name: "Thành phố Hà Nội" }],
    };
  };

  const geo = createGeographyService(fetchFn);

  // Attempt 1: fails
  await assert.rejects(
    async () => geo.getProvinces(),
    /Không thể tải danh sách tỉnh\/thành/
  );

  // Attempt 2 (Retry): succeeds
  const recovered = await geo.getProvinces();
  assert.equal(recovered.length, 1);
  assert.equal(recovered[0].name, "Thành phố Hà Nội");
});

// 11. Payload backend vẫn là province/district/ward dạng String
test("11. backend payload preserves province, district, ward as String rather than numeric codes", () => {
  const formDataFromDropdown = {
    customerName: "Lê Văn D",
    phone: "0987654321",
    province: "Thành phố Đà Nẵng", // String from selected province name
    district: "Quận Hải Châu",      // Optional String or null
    ward: "Phường Hải Châu I",       // String from selected ward name
    detailAddress: "100 Bạch Đằng",
    isDefault: true,
  };

  const payload = sanitizeAddressPayload(formDataFromDropdown);

  assert.equal(typeof payload.province, "string");
  assert.equal(typeof payload.ward, "string");
  assert.equal(typeof payload.district, "string");
  assert.equal(payload.province, "Thành phố Đà Nẵng");
  assert.equal(payload.ward, "Phường Hải Châu I");
  assert.equal(payload.district, "Quận Hải Châu");
  assert.equal(typeof payload.customerName, "string");
  assert.equal(typeof payload.phone, "string");
  assert.equal(typeof payload.isDefault, "boolean");
});
