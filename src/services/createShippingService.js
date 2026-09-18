export function createShippingService(apiClient) {
  return {
    async calculateShipping({ province, district, ward, isExpress }) {
      const payload = {
        province: typeof province === "string" ? province.trim() : province,
        district: district && typeof district === "string" && district.trim() !== "" ? district.trim() : null,
        ward: typeof ward === "string" ? ward.trim() : ward,
        isExpress: Boolean(isExpress),
      };
      const response = await apiClient.post("/shipping/calculate", payload);
      return response.data;
    },
  };
}
