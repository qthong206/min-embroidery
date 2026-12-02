export function completedOrderProductIds(orders) {
  return [...new Set((orders || [])
    .filter((order) => order?.status === "COMPLETED")
    .flatMap((order) => (order.items || []).map((item) => Number(item.productId)))
    .filter((productId) => Number.isFinite(productId) && productId > 0))];
}

export async function loadProductReviewEligibility(productIds, reviewService) {
  const entries = await Promise.all(productIds.map(async (productId) => {
    try {
      const value = await reviewService.getEligibility(productId);
      return [productId, { status: "ready", value }];
    } catch (error) {
      return [productId, { status: "error", value: null, error }];
    }
  }));
  return Object.fromEntries(entries);
}

export function reviewActionForOrder(order, eligibilityByProduct) {
  if (order?.status !== "COMPLETED") return null;
  const productIds = [...new Set((order.items || []).map((item) => Number(item.productId)).filter(Number.isFinite))];
  if (productIds.length === 0) return null;

  const entries = productIds.map((productId) => eligibilityByProduct[productId]);
  if (entries.some((entry) => !entry)) return { loading: true };

  const actionable = productIds.filter((productId) => {
    const entry = eligibilityByProduct[productId];
    return entry.status === "ready" && (entry.value?.eligible === true || Boolean(entry.value?.review));
  });
  if (actionable.length === 0) return null;

  const firstUnreviewed = actionable.find((productId) => !eligibilityByProduct[productId].value?.review);
  const productId = firstUnreviewed ?? actionable[0];
  return {
    loading: false,
    productId,
    directToProduct: productIds.length === 1,
    label: firstUnreviewed ? "Đánh giá sản phẩm" : "Sửa đánh giá",
  };
}
