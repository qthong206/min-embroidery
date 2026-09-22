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
    publish({ loading: true, loadError: null, eligibility: null });
    try {
      const requests = [reviewService.getProductReviews(productId), reviewService.getSummary(productId)];
      if (authenticated) requests.push(reviewService.getEligibility(productId));
      const [reviews, summary, eligibility = null] = await Promise.all(requests);
      publish({ reviews, summary: summary || emptySummary, eligibility, loading: false });
    } catch (error) {
      publish({ loading: false, loadError: normalizeError(error).message || "Không thể tải đánh giá." });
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
