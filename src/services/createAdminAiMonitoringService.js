export function createAdminAiMonitoringService(apiClient) {
  return {
    async getOverview() {
      const response = await apiClient.get("/admin/ai/overview");
      return response.data;
    },
    async getSettings() {
      const response = await apiClient.get("/admin/ai/settings");
      return response.data;
    },
    async updateSettings(settings) {
      const response = await apiClient.put("/admin/ai/settings", settings);
      return response.data;
    },
    async listFaq(page = 0, size = 10) {
      const response = await apiClient.get(`/admin/ai/knowledge-base?page=${page}&size=${size}`);
      return response.data;
    },
    async createFaq(data) {
      const response = await apiClient.post("/admin/ai/knowledge-base", data);
      return response.data;
    },
    async updateFaq(id, data) {
      const response = await apiClient.put(`/admin/ai/knowledge-base/${id}`, data);
      return response.data;
    },
    async setFaqActive(id, isActive) {
      const response = await apiClient.patch(`/admin/ai/knowledge-base/${id}/active`, { isActive });
      return response.data;
    },
    async deleteFaq(id) {
      await apiClient.delete(`/admin/ai/knowledge-base/${id}`);
    },
    async searchConversations({ page = 0, size = 10, search = "" } = {}) {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("size", String(size));
      if (search) params.set("search", search);
      const response = await apiClient.get(`/admin/ai/conversations?${params}`);
      return response.data;
    },
    async getConversation(id) {
      if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
        throw new Error("Invalid conversation ID");
      }
      const response = await apiClient.get(`/admin/ai/conversations/${Number(id)}`);
      return response.data;
    },
  };
}
