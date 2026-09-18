export function createAdminCategoryService(apiClient) {
  return {
    async getCategories() {
      const response = await apiClient.get("/categories");
      return response.data;
    },

    async getCategoryById(id) {
      const response = await apiClient.get(`/categories/${id}`);
      return response.data;
    },

    async createCategory(data) {
      const payload = {
        name: typeof data?.name === "string" ? data.name.trim() : "",
        description: typeof data?.description === "string" ? data.description.trim() : "",
        productType: data?.productType ? String(data.productType).trim() : null,
        trongLuongMacDinh:
          data?.trongLuongMacDinh != null && !isNaN(Number(data.trongLuongMacDinh))
            ? Number(data.trongLuongMacDinh)
            : 500,
        isNew: Boolean(data?.isNew),
        parentId:
          data?.parentId != null && data.parentId !== "" ? Number(data.parentId) : null,
      };
      const response = await apiClient.post("/categories", payload);
      return response.data;
    },

    async updateCategory(id, data) {
      const payload = {
        name: typeof data?.name === "string" ? data.name.trim() : "",
        description: typeof data?.description === "string" ? data.description.trim() : "",
        productType: data?.productType ? String(data.productType).trim() : null,
        trongLuongMacDinh:
          data?.trongLuongMacDinh != null && !isNaN(Number(data.trongLuongMacDinh))
            ? Number(data.trongLuongMacDinh)
            : 500,
        isNew: Boolean(data?.isNew),
        parentId:
          data?.parentId != null && data.parentId !== "" ? Number(data.parentId) : null,
      };
      const response = await apiClient.put(`/categories/${id}`, payload);
      return response.data;
    },

    async deleteCategory(id) {
      const response = await apiClient.delete(`/categories/${id}`);
      return response.data;
    },
  };
}
