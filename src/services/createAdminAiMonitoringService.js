export function createAdminAiMonitoringService(apiClient) {
  return {
    async getOverview() {
      const response = await apiClient.get("/admin/ai/overview");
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
