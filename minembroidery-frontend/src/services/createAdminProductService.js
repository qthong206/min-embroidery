export function createAdminProductService(apiClient) {
  function sanitizePayload(data) {
    return {
      name: typeof data?.name === "string" ? data.name.trim() : "",
      description: typeof data?.description === "string" ? data.description.trim() : "",
      mainImage: typeof data?.mainImage === "string" ? data.mainImage.trim() : "",
      subImages: Array.isArray(data?.subImages)
        ? data.subImages
            .map((img) => (typeof img === "string" ? img.trim() : typeof img?.imageUrl === "string" ? img.imageUrl.trim() : ""))
            .filter(Boolean)
        : [],
      videoUrl: typeof data?.videoUrl === "string" ? data.videoUrl.trim() : "",
      price: data?.price != null && !isNaN(Number(data.price)) ? Number(data.price) : 0,
      categoryId: data?.categoryId != null && data.categoryId !== "" ? Number(data.categoryId) : null,
      sizeOptionId: data?.sizeOptionId != null && data.sizeOptionId !== "" ? Number(data.sizeOptionId) : null,
      stock: data?.stock != null && !isNaN(Number(data.stock)) ? Number(data.stock) : 0,
      trongLuongRieng:
        data?.trongLuongRieng != null && data.trongLuongRieng !== "" && !isNaN(Number(data.trongLuongRieng))
          ? Number(data.trongLuongRieng)
          : null,
      completionTime: typeof data?.completionTime === "string" ? data.completionTime.trim() : "",
      customerNote: typeof data?.customerNote === "string" ? data.customerNote.trim() : "",
      adminNote: typeof data?.adminNote === "string" ? data.adminNote.trim() : "",
      discountPercent:
        data?.discountPercent != null && !isNaN(Number(data.discountPercent))
          ? Number(data.discountPercent)
          : 0,
      enableDiscount: Boolean(data?.enableDiscount),
      isNew: Boolean(data?.isNew),
      isActive: data?.isActive !== undefined ? Boolean(data.isActive) : true,
    };
  }

  return {
    async uploadImages(files) {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));
      const response = await apiClient.post("/admin/product-images", formData);
      return Array.isArray(response.data?.urls) ? response.data.urls : [];
    },

    async getProducts() {
      const response = await apiClient.get("/admin/products");
      return response.data;
    },

    async getProductById(id) {
      const response = await apiClient.get(`/products/${id}`);
      return response.data;
    },

    async createProduct(data) {
      const payload = sanitizePayload(data);
      const response = await apiClient.post("/products", payload);
      return response.data;
    },

    async updateProduct(id, data) {
      const payload = sanitizePayload(data);
      const response = await apiClient.put(`/products/${id}`, payload);
      return response.data;
    },

    async deleteProduct(id) {
      const response = await apiClient.delete(`/products/${id}`);
      return response.data;
    },
  };
}
