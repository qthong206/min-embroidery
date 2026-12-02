export function createAdminOrderService(apiClient) {
  return {
    async getOrders({ page = 0, size = 20, status, q } = {}) {
      const params = {
        page,
        size,
      };
      if (status && typeof status === "string" && status.trim() !== "") {
        params.status = status.trim();
      }
      if (q && typeof q === "string" && q.trim() !== "") {
        params.q = q.trim();
      }
      const response = await apiClient.get("/orders", { params });
      return response.data;
    },

    async getOrderById(orderId) {
      const response = await apiClient.get(`/orders/${orderId}`);
      return response.data;
    },

    async updateOrderStatus(orderId, status) {
      const response = await apiClient.put(`/orders/${orderId}/status`, { status });
      return response.data;
    },

    async confirmPayment(orderId) {
      const response = await apiClient.put(`/admin/orders/${orderId}/payment-status`, {
        paymentStatus: "PAID",
      });
      return response.data;
    },

    async createShipment(orderId) {
      const response = await apiClient.post(`/admin/orders/${orderId}/shipment`);
      return response.data;
    },

    async refreshShipment(orderId) {
      const response = await apiClient.post(`/admin/orders/${orderId}/shipment/refresh`);
      return response.data;
    },
  };
}
