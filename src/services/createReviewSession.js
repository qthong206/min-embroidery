const emptySummary = Object.freeze({ averageRating: 0, reviewCount: 0, breakdown: {} });

function calculateSummary(reviews) {
  const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  for (const review of reviews) {
    const rating = Number(review.rating);
    if (rating >= 1 && rating <= 5) {
      breakdown[rating] += 1;
      total += rating;
    }
  }
  return {
    averageRating: reviews.length ? total / reviews.length : 0,
    reviewCount: reviews.length,
    breakdown,
  };
}

export function createReviewSession({ reviewService, normalizeError = (error) => ({ message: error?.message || "Lỗi hệ thống" }) }) {
  let state = {
    reviews: [],
    summary: emptySummary,
    eligibility: null,
    eligibilityError: null,
    loading: false,
    loadError: null,
    saving: false,
    saveError: null,
  };
  const listeners = new Set();
  const publish = (next) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };

  async function load(productId, authenticated = false) {
    publish({ loading: true, loadError: null, eligibility: null, eligibilityError: null });
    try {
      const publicReviews = Promise.all([
        reviewService.getProductReviews(productId),
        reviewService.getSummary(productId),
      ]);
      const eligibilityRequest = authenticated
        ? reviewService.getEligibility(productId)
          .then((value) => ({ value, error: null }))
          .catch((error) => ({ value: null, error }))
        : Promise.resolve({ value: null, error: null });
      const [[reviews, summary], eligibilityResult] = await Promise.all([publicReviews, eligibilityRequest]);
      publish({
        reviews,
        summary: summary || emptySummary,
        eligibility: eligibilityResult.value,
        eligibilityError: eligibilityResult.error
          ? normalizeError(eligibilityResult.error).message || "Chưa thể kiểm tra quyền đánh giá."
          : null,
        loading: false,
      });
    } catch (error) {
      publish({
        loading: false,
        loadError: normalizeError(error).message || "Không thể tải đánh giá.",
        eligibilityError: null,
      });
    }
  }

  async function save(productId, payload) {
    if (state.saving) return null;
    const rating = Number(payload.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      publish({ saveError: "Vui lòng chọn số sao từ 1 đến 5." });
      return null;
    }
    const comment = String(payload.comment || "").trim();
    if (comment.length > 2000) {
      publish({ saveError: "Nội dung đánh giá không được vượt quá 2000 ký tự." });
      return null;
    }

    publish({ saving: true, saveError: null });
    try {
      const existing = state.eligibility?.review;
      const saved = existing
        ? await reviewService.update(existing.id, { rating, comment })
        : await reviewService.create(productId, { rating, comment });
      const nextReviews = existing
        ? state.reviews.map((review) => Number(review.id) === Number(saved.id) ? saved : review)
        : [saved, ...state.reviews];
      publish({
        reviews: nextReviews,
        summary: calculateSummary(nextReviews),
        eligibility: { eligible: true, review: saved },
        saving: false,
        saveError: null,
      });
      return saved;
    } catch (error) {
      publish({ saving: false, saveError: normalizeError(error).message || "Không thể lưu đánh giá." });
      return null;
    }
  }

  return {
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    load,
    save,
  };
}
