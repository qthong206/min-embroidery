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
  };
}
