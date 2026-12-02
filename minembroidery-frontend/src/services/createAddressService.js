export function createAddressService(apiClient) {
  return {
    async getMyAddresses() {
      const response = await apiClient.get("/addresses");
      return response.data;
    },

    async createAddress(data) {
      const response = await apiClient.post("/addresses", data);
      return response.data;
    },

    async updateAddress(id, data) {
      const response = await apiClient.put(`/addresses/${id}`, data);
      return response.data;
    },

    async deleteAddress(id) {
      const response = await apiClient.delete(`/addresses/${id}`);
      return response.data;
    },

    async setDefaultAddress(id) {
      const response = await apiClient.put(`/addresses/${id}/set-default`);
      return response.data;
    },
  };
}
