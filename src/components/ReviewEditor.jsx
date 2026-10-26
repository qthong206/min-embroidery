import { useRef, useState } from "react";
import { apiError } from "../services/apiError";
import { reviewApi } from "../services/reviewApi";

export default function ReviewEditor({ productId, productName, existingReview, onSaved, onClose }) {
  const [rating, setRating] = useState(existingReview?.rating || 5);
  const [comment, setComment] = useState(existingReview?.comment || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const savingRef = useRef(false);

  const submit = async (event) => {
    event.preventDefault();
    if (savingRef.current) return;
    if (!Number.isInteger(Number(rating)) || Number(rating) < 1 || Number(rating) > 5) {
      setError("Vui lòng chọn số sao từ 1 đến 5.");
      return;
    }
    const normalized = comment.trim();
    if (normalized.length > 2000) {
      setError("Nội dung đánh giá không được vượt quá 2000 ký tự.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const saved = existingReview
        ? await reviewApi.update(existingReview.id, { rating: Number(rating), comment: normalized })
        : await reviewApi.create(productId, { rating: Number(rating), comment: normalized });
      onSaved(saved);
    } catch (requestError) {
      setError(apiError(requestError).message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" data-review-editor>
      <div>
        <p className="font-serif text-[#332E29] font-semibold">
          {existingReview ? "Sửa đánh giá" : "Viết đánh giá"} {productName ? `— ${productName}` : "sản phẩm"}
        </p>
        <div className="flex gap-1 mt-2" role="radiogroup" aria-label="Số sao">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={Number(rating) === star}
              aria-label={`${star} sao`}
              onClick={() => setRating(star)}
              className={`text-2xl ${star <= rating ? "text-[#D59A45]" : "text-[#C8C0B5]"}`}
            >
              ★
            </button>
          ))}
        </div>
      </div>
      <label className="block text-xs text-[#7A7369]">
        Nhận xét
        <textarea
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          maxLength={2000}
          rows={4}
          className="mt-1 w-full rounded-2xl border border-[#DED9D0] bg-white/70 p-3 text-sm text-[#332E29] focus:outline-none focus:border-[#849CA9]"
          placeholder="Chia sẻ trải nghiệm của bạn..."
        />
        <span className="block text-right text-[10px] text-[#A39B8F]">{comment.length}/2000</span>
      </label>
      {error && <p className="text-xs text-[#D48A7A]">{error}</p>}
      <div className="flex justify-end gap-2">
        {onClose && (
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 rounded-xl text-xs text-[#7A7369] bg-[#EBE7E0] disabled:opacity-50">
            Đóng
          </button>
        )}
        <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#849CA9] disabled:opacity-50">
          {saving ? "Đang lưu..." : existingReview ? "Lưu thay đổi" : "Gửi đánh giá"}
        </button>
      </div>
    </form>
  );
}
