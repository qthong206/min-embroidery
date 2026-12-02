export function createAdminExpenseService(apiClient) {
  return {
    async getExpenses({ page = 0, size = 20, q, from, to } = {}) {
      const params = {
        page,
        size,
      };
      if (typeof q === "string" && q.trim() !== "") {
        params.q = q.trim();
      }
      if (typeof from === "string" && from.trim() !== "") {
        params.from = from.trim();
      }
      if (typeof to === "string" && to.trim() !== "") {
        params.to = to.trim();
      }
      const response = await apiClient.get("/admin/expenses", { params });
      return response.data;
    },

    async getExpenseById(id) {
      const response = await apiClient.get(`/admin/expenses/${id}`);
      return response.data;
    },

    async createExpense(expenseData) {
      const response = await apiClient.post("/admin/expenses", expenseData);
      return response.data;
    },

    async updateExpense(id, expenseData) {
      const response = await apiClient.put(`/admin/expenses/${id}`, expenseData);
      return response.data;
    },

    async deleteExpense(id) {
      const response = await apiClient.delete(`/admin/expenses/${id}`);
      return response.data;
    },
  };
}
