export function createReviewService(apiClient) {
  return {
    async getProductReviews(productId) {
      const response = await apiClient.get(`/reviews/product/${productId}`);
      return Array.isArray(response.data) ? response.data : [];
    },

    async getSummary(productId) {
      const response = await apiClient.get(`/reviews/product/${productId}/summary`);
      return response.data;
    },

    async getMine() {
      const response = await apiClient.get("/reviews/me");
      return Array.isArray(response.data) ? response.data : [];
    },

    async getEligibility(productId) {
      const response = await apiClient.get(`/reviews/eligibility/${productId}`);
      return response.data;
    },

    async create(productId, payload) {
      const response = await apiClient.post(`/reviews/product/${productId}`, payload);
      return response.data;
    },

    async update(reviewId, payload) {
      const response = await apiClient.put(`/reviews/${reviewId}`, payload);
      return response.data;
    },

    async remove(reviewId) {
      await apiClient.delete(`/reviews/${reviewId}`);
    },
  };
}
