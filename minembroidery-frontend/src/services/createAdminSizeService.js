export function createAdminSizeService(apiClient) {
  const payload = (data) => ({
    name: typeof data?.name === "string" ? data.name.trim() : "",
    categoryId: data?.categoryId != null && data.categoryId !== "" ? Number(data.categoryId) : null,
  });

  return {
    async getSizes(categoryId) {
      const config = categoryId != null && categoryId !== "" ? { params: { categoryId: Number(categoryId) } } : undefined;
      const response = await apiClient.get("/admin/sizes", config);
      return response.data;
    },
    async createSize(data) {
      const response = await apiClient.post("/admin/sizes", payload(data));
      return response.data;
    },
    async updateSize(id, data) {
      const response = await apiClient.put(`/admin/sizes/${id}`, payload(data));
      return response.data;
    },
    async deleteSize(id) {
      const response = await apiClient.delete(`/admin/sizes/${id}`);
      return response.data;
    },
  };
}
