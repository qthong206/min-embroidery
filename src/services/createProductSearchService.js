export function createProductSearchService(apiClient) {
  return {
    async getCategories() {
      const response = await apiClient.get("/categories");
      return Array.isArray(response.data) ? response.data : [];
    },

    async getProducts({ keyword, categoryId } = {}) {
      const params = {};
      const normalized = String(keyword || "").trim();
      if (normalized) params.keyword = normalized;
      if (categoryId != null) params.categoryId = categoryId;
      const response = await apiClient.get("/products", { params });
      return Array.isArray(response.data) ? response.data : [];
    },
  };
}

export function buildProductSearchUrl(keyword, currentSearch = "", preserveCategory = false) {
  const params = preserveCategory ? new URLSearchParams(currentSearch) : new URLSearchParams();
  const normalized = String(keyword || "").trim();
  if (normalized) params.set("keyword", normalized);
  else params.delete("keyword");
  const query = params.toString();
  return `/products${query ? `?${query}` : ""}`;
}
