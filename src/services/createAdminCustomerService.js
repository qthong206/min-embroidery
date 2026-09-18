export function createAdminCustomerService(apiClient) {
  return {
    async getCustomers({ page = 0, size = 20, q, status } = {}) {
      const params = {
        page,
        size,
      };
      if (typeof q === "string" && q.trim() !== "") {
        params.q = q.trim();
      }
      if (typeof status === "string" && status.trim() !== "") {
        params.status = status.trim();
      }
      const response = await apiClient.get("/admin/customers", { params });
      return response.data;
    },

    async getCustomerById(id) {
      const response = await apiClient.get(`/admin/customers/${id}`);
      return response.data;
    },

    async updateCustomerStatus(id, status) {
      const response = await apiClient.put(`/admin/customers/${id}/status`, { status });
      return response.data;
    },
  };
}
