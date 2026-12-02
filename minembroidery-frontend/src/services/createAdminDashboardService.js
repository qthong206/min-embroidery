export function createAdminDashboardService(apiClient) {
  return {
    async getDashboard({ from, to } = {}) {
      const params = {};
      if (typeof from === "string" && from.trim() !== "") {
        params.from = from.trim();
      }
      if (typeof to === "string" && to.trim() !== "") {
        params.to = to.trim();
      }
      const response = await apiClient.get("/admin/dashboard", { params });
      return response.data;
    },
  };
}
