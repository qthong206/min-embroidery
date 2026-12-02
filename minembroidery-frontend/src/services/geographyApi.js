const BASE_URL = "https://provinces.open-api.vn/api/v2";

export function createGeographyService(fetchFn = globalThis.fetch) {
  return {
    async getProvinces() {
      const res = await fetchFn(`${BASE_URL}/p/`);
      if (!res.ok) {
        throw new Error(`Không thể tải danh sách tỉnh/thành (HTTP ${res.status})`);
      }
      const data = await res.json();
      return Array.isArray(data)
        ? data.map((p) => ({
            code: p.code,
            name: p.name,
          }))
        : [];
    },

    async getWards(provinceCode) {
      if (!provinceCode) return [];
      const res = await fetchFn(`${BASE_URL}/p/${provinceCode}?depth=2`);
      if (!res.ok) {
        throw new Error(`Không thể tải danh sách phường/xã (HTTP ${res.status})`);
      }
      const data = await res.json();
      const wards = Array.isArray(data?.wards) ? data.wards : [];
      return wards.map((w) => ({
        code: w.code,
        name: w.name,
        provinceCode: w.province_code,
      }));
    },
  };
}

export const geographyApi = createGeographyService();

export function findProvinceByName(provinces, name) {
  if (!name || !Array.isArray(provinces)) return null;
  const trimmed = name.trim().toLowerCase();
  const exact = provinces.find((p) => p.name.toLowerCase() === trimmed);
  if (exact) return exact;

  const stripped = trimmed.replace(/^(tỉnh|thành phố)\s+/i, "");
  return (
    provinces.find((p) => {
      const pStripped = p.name.toLowerCase().replace(/^(tỉnh|thành phố)\s+/i, "");
      return pStripped === stripped;
    }) || null
  );
}

export function findWardByName(wards, name) {
  if (!name || !Array.isArray(wards)) return null;
  const trimmed = name.trim().toLowerCase();
  const exact = wards.find((w) => w.name.toLowerCase() === trimmed);
  if (exact) return exact;

  const stripped = trimmed.replace(/^(phường|xã|thị trấn)\s+/i, "");
  return (
    wards.find((w) => {
      const wStripped = w.name.toLowerCase().replace(/^(phường|xã|thị trấn)\s+/i, "");
      return wStripped === stripped;
    }) || null
  );
}
