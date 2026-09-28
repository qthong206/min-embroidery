export const PRODUCT_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const allowedTypes = new Set(PRODUCT_IMAGE_ACCEPT.split(","));

export function validateProductImageFile(file) {
  if (!file || !allowedTypes.has(file.type)) {
    return "Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.";
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "Tệp ảnh không được để trống.";
  }
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) {
    return "Mỗi ảnh sản phẩm không được vượt quá 5MB.";
  }
  return null;
}

export function existingProductImages(product) {
  const urls = [product?.mainImage, ...(Array.isArray(product?.subImages) ? product.subImages : [])]
    .filter((url, index, list) => typeof url === "string" && url.trim() && list.indexOf(url) === index);
  return urls.map((url, index) => ({
    id: `existing-${index}-${url}`,
    url,
    previewUrl: url,
    file: null,
    isMain: index === 0,
  }));
}

export function appendProductImageFiles(current, files, createObjectUrl = (file) => URL.createObjectURL(file)) {
  const selected = Array.from(files || []);
  for (const file of selected) {
    const error = validateProductImageFile(file);
    if (error) return { images: current, error };
  }

  const additions = selected.map((file, index) => ({
    id: `new-${Date.now()}-${index}-${file.name}`,
    url: null,
    previewUrl: createObjectUrl(file),
    file,
    isMain: false,
  }));
  let images = [...current, ...additions];
  if (images.length > 0 && !images.some((image) => image.isMain)) {
    images = images.map((image, index) => ({ ...image, isMain: index === 0 }));
  }
  return { images, error: null };
}

export function selectMainProductImage(images, id) {
  return images.map((image) => ({ ...image, isMain: image.id === id }));
}

export function removeProductImage(images, id) {
  const removed = images.find((image) => image.id === id);
  const remaining = images.filter((image) => image.id !== id).map((image) => ({ ...image }));
  if (removed?.isMain && remaining.length > 0) remaining[0].isMain = true;
  return remaining;
}

export function resolveProductImagePayload(images, uploadedUrls) {
  const resolved = applyUploadedImageUrls(images, uploadedUrls);
  const main = resolved.find((image) => image.isMain) || resolved[0];
  return {
    mainImage: main?.url || "",
    subImages: resolved.filter((image) => image !== main).map((image) => image.url).filter(Boolean),
  };
}

export function applyUploadedImageUrls(images, uploadedUrls) {
  let uploadIndex = 0;
  return images.map((image) => ({
    ...image,
    url: image.file ? uploadedUrls[uploadIndex++] : image.url,
    previewUrl: image.file ? uploadedUrls[uploadIndex - 1] : image.previewUrl,
    file: null,
  }));
}
