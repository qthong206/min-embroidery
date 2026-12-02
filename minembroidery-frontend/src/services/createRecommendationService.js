export function createRecommendationService(apiClient) {
  return {
    async home({ limit = 20, signal } = {}) {
      const response = await apiClient.get("/recommendations", { params: { limit }, signal });
      return Array.isArray(response.data) ? response.data : [];
    },
    async forProduct(productId, { limit = 4, signal } = {}) {
      const response = await apiClient.get(`/products/${productId}/recommendations`, { params: { limit }, signal });
      return Array.isArray(response.data) ? response.data : [];
    },
    async recordView(productId) {
      await apiClient.post(`/recommendations/views/${productId}`);
    },
  };
}
