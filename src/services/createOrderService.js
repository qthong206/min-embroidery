export function createOrderService(apiClient) {
  return {
    async createOrder({ addressId, paymentMethod, isExpressShipping, customerNote }) {
      const payload = {
        addressId,
        paymentMethod,
        isExpressShipping: Boolean(isExpressShipping),
        customerNote: typeof customerNote === "string" && customerNote.trim() !== "" ? customerNote.trim() : null,
      };
      const response = await apiClient.post("/orders", payload);
      return response.data;
    },

    async getMyOrders() {
      const response = await apiClient.get("/orders/my");
      return Array.isArray(response.data) ? response.data : [];
    },

    async getOrderStatus(orderId) {
      const response = await apiClient.get(`/orders/${orderId}/status`);
      return response.data;
    },
  };
}
