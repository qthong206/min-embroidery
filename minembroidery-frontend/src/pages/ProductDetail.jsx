import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { apiError } from "../services/apiError";
import api from "../services/api";
import { useCart } from "../contexts/CartContext";
import { useAuth } from "../contexts/AuthContext";
import ReviewEditor from "../components/ReviewEditor";
import { reviewApi } from "../services/reviewApi";
import { createReviewSession } from "../services/createReviewSession";
import ProductCard from "../components/ProductCard";
import { recommendationApi } from "../services/recommendationApi";

function formatReviewDate(value) {
    if (!value) return "";
    return new Date(value).toLocaleDateString("vi-VN");
}

function Stars({ rating }) {
    const normalizedRating = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return (
        <span className="whitespace-nowrap text-[#D59A45]" aria-label={`${normalizedRating} trên 5 sao`}>
            {"★".repeat(normalizedRating)}<span className="text-[#C8C0B5]">{"★".repeat(5 - normalizedRating)}</span>
        </span>
    );
}

const ProductDetail = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { addToCart } = useCart();
    const { status, user } = useAuth();

    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [quantity, setQuantity] = useState(1);
    const [activeImage, setActiveImage] = useState(null);
    const [failedImages, setFailedImages] = useState([]);
    const [adding, setAdding] = useState(false);
    const [message, setMessage] = useState(null);
    const [reviewSession] = useState(() => createReviewSession({ reviewService: reviewApi, normalizeError: apiError }));
    const [reviewState, setReviewState] = useState(reviewSession.getSnapshot());
    const [recommendationRetry, setRecommendationRetry] = useState(0);
    const [recommendationResult, setRecommendationResult] = useState({ key: null, products: [], error: false });
    const recommendationKey = `${id}:${status}:${user?.id ?? "guest"}:${recommendationRetry}`;
    const recommendationLoading = recommendationResult.key !== recommendationKey;
    const recommendationError = !recommendationLoading && recommendationResult.error;
    const recommendations = recommendationLoading ? [] : recommendationResult.products;

    useEffect(() => {
        setLoading(true);
        api.get(`/products/${id}`)
            .then((response) => {
                setProduct(response.data);
                setQuantity(1);
                setActiveImage(response.data.mainImage);
            })
            .catch((error) => console.error("Lỗi tải sản phẩm:", apiError(error).code))
            .finally(() => setLoading(false));
    }, [id]);

    useEffect(() => {
        if (!loading && product && location.hash === "#product-reviews") {
            requestAnimationFrame(() => document.getElementById("product-reviews")?.scrollIntoView({ behavior: "smooth", block: "start" }));
        }
    }, [loading, product, location.hash]);

    useEffect(() => {
        const unsubscribe = reviewSession.subscribe(() => setReviewState(reviewSession.getSnapshot()));
        reviewSession.load(id, status === "authenticated");
        return unsubscribe;
    }, [id, status, reviewSession]);

    useEffect(() => {
        if (status === "initializing") return;
        const controller = new AbortController();
        recommendationApi.forProduct(id, { signal: controller.signal })
            .then((products) => { if (!controller.signal.aborted) setRecommendationResult({ key: recommendationKey, products, error: false }); })
            .catch(() => { if (!controller.signal.aborted) setRecommendationResult({ key: recommendationKey, products: [], error: true }); });
        return () => controller.abort();
    }, [id, status, user?.id, recommendationKey]);

    useEffect(() => {
        if (status !== "authenticated" || user?.role !== "USER" || product?.id?.toString() !== id) return;
        recommendationApi.recordView(product.id).catch(() => {});
    }, [id, product?.id, status, user?.role]);

    const handleAddToCart = async () => {
        if (status === "initializing" || status === "error") return;
        if (status !== "authenticated") {
            navigate("/login", { state: { from: location.pathname + location.search } });
            return;
        }
        setAdding(true);
        setMessage(null);
        try {
            await addToCart(product.id, quantity);
        } catch (error) {
            setMessage({ type: "error", text: apiError(error).message });
        } finally {
            setAdding(false);
        }
    };

    if (loading) {
        return (
            <div className="flex h-96 flex-col items-center justify-center gap-3 pt-28 text-[#7A7369]" role="status">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#849CA9] border-t-transparent" />
                <p className="text-base">Đang tải sản phẩm...</p>
            </div>
        );
    }

    if (!product) {
        return (
            <div className="flex min-h-[32rem] flex-col items-center justify-center gap-5 px-4 pt-28 text-center">
                <h1 className="font-serif text-3xl text-[#332E29]">Không tìm thấy sản phẩm</h1>
                <p className="text-base text-[#7A7369]">Sản phẩm có thể đã được cập nhật hoặc không còn hiển thị.</p>
                <button onClick={() => navigate("/products")} className="rounded-full bg-[#849CA9] px-6 py-3 text-sm font-semibold text-white hover:bg-[#70A1B7]">Quay lại danh sách</button>
            </div>
        );
    }

    const hasDiscount = product.enableDiscount && product.discountPercent > 0;
    const displayPrice = hasDiscount ? product.price * (1 - product.discountPercent / 100) : product.price;
    const outOfStock = product.stock <= 0;
    const allImages = [...new Set([product.mainImage, ...(product.subImages || [])].filter(Boolean))];
    const visibleGalleryImages = allImages.filter((image) => !failedImages.includes(image));
    const reviewCount = Number(reviewState.summary.reviewCount || 0);

    return (
        <main className="product-detail-page catalogue-page craft-paper mx-auto flex w-full max-w-[92rem] flex-col gap-20 px-4 pb-24 pt-28 sm:px-6 lg:px-10">
            <button
                type="button"
                onClick={() => navigate(-1)}
                className="flex min-h-11 w-fit items-center gap-2 text-sm font-semibold text-[#7A7369] hover:text-[#849CA9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9]"
            >
                <span aria-hidden="true">←</span> Quay lại bộ sưu tập
            </button>

            <section className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(22rem,0.92fr)] lg:gap-16 xl:gap-24" aria-labelledby="product-title">
                <div className="detail-gallery min-w-0">
                    <div className="detail-image-frame">
                        <div className="detail-image-niche">
                            {activeImage && !failedImages.includes(activeImage) ? (
                                <img
                                    src={activeImage}
                                    alt={product.name}
                                    className="h-full w-full object-cover"
                                    onError={() => setFailedImages((current) => current.includes(activeImage) ? current : [...current, activeImage])}
                                />
                            ) : (
                                <div className="flex h-full flex-col items-center justify-center gap-5 bg-[linear-gradient(145deg,#F3EFEB,#E2DACF)] text-center">
                                    <span className="font-serif text-lg tracking-[0.18em] text-[#7A7369]">MIN EMBROIDERY</span>
                                </div>
                            )}
                            {outOfStock && <span className="detail-image-stock detail-stock detail-stock--empty">Hết hàng</span>}
                        </div>
                    </div>

                    {visibleGalleryImages.length > 1 && (
                        <div className="detail-thumbnails" aria-label="Ảnh sản phẩm">
                            {visibleGalleryImages.map((image, index) => (
                                <button
                                    type="button"
                                    key={image}
                                    onClick={() => setActiveImage(image)}
                                    aria-label={`Xem ảnh ${index + 1}`}
                                    aria-pressed={activeImage === image}
                                    className={`h-20 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-[#F3EFEB] transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] sm:h-24 sm:w-20 ${activeImage === image ? "border-[#849CA9]" : "border-[#D5C9B9] hover:border-[#849CA9]/60"}`}
                                >
                                    <img src={image} alt="" onError={() => setFailedImages((current) => current.includes(image) ? current : [...current, image])} className="h-full w-full object-cover" />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="detail-product-info lg:sticky lg:top-28">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#5C544A]">{product.categoryName || "Tác phẩm"}</span>
                        {product.isNew && <span className="rounded-full border border-[#849CA9]/40 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#849CA9]">Mới</span>}
                        {hasDiscount && <span className="rounded-full bg-[#D48A7A] px-2.5 py-1 text-xs font-semibold text-white">-{product.discountPercent}%</span>}
                    </div>

                    <h1 id="product-title" className="mt-5 font-serif text-[clamp(2.5rem,5vw,4.75rem)] leading-[1.03] tracking-[-0.025em] text-[#332E29] [text-wrap:balance]">{product.name}</h1>

                    {!reviewState.loading && !reviewState.loadError && (
                        <a href="#product-reviews" className="mt-5 inline-flex items-center gap-2 text-sm text-[#7A7369] underline decoration-[#D5C9B9] underline-offset-4 hover:text-[#849CA9]">
                            <Stars rating={reviewState.summary.averageRating} />
                            {reviewCount > 0 ? `${Number(reviewState.summary.averageRating).toFixed(1)} · ${reviewCount} đánh giá` : "Chưa có đánh giá"}
                        </a>
                    )}

                    <div className="mt-7 flex flex-wrap items-baseline gap-3 border-b border-[#D5C9B9]/70 pb-7">
                        <span className="text-3xl font-bold text-[#332E29]">{displayPrice.toLocaleString("vi-VN")}đ</span>
                        {hasDiscount && <span className="text-base text-[#7A7369] line-through">{product.price.toLocaleString("vi-VN")}đ</span>}
                        {product.stock != null && <span className={`detail-stock ${outOfStock ? "detail-stock--empty" : ""}`}>{outOfStock ? "Hết hàng" : `Còn ${product.stock} sản phẩm`}</span>}
                    </div>

                    {product.description && <p className="mt-7 text-base leading-8 text-[#7A7369]">{product.description}</p>}

                    {(product.sizeOptionName || product.size) && !["Chưa cập nhật", "Liên hệ cửa hàng"].includes(product.sizeOptionName || product.size) && (
                        <dl className="mt-8 border-y border-[#D5C9B9]/65">
                            <div className="grid grid-cols-[8rem_1fr] gap-4 py-4 text-sm sm:grid-cols-[10rem_1fr]">
                                <dt className="font-semibold text-[#7A7369]">Kích thước</dt>
                                <dd className="text-[#332E29]">{product.sizeOptionName || product.size}</dd>
                            </div>
                        </dl>
                    )}

                    <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                        <div className="flex h-13 items-center justify-between rounded-full border border-[#D5C9B9] bg-[#F3EFEB]/75 sm:w-36" aria-label="Số lượng">
                            <button type="button" aria-label="Giảm số lượng" disabled={outOfStock || quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="h-full min-w-12 rounded-l-full text-xl text-[#7A7369] hover:bg-[#E2DACF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#849CA9]">−</button>
                            <span className="min-w-8 text-center text-base font-bold text-[#332E29]">{quantity}</span>
                            <button type="button" aria-label="Tăng số lượng" disabled={outOfStock || (product.stock != null && quantity >= product.stock)} onClick={() => setQuantity((value) => Math.min(product.stock ?? Infinity, value + 1))} className="h-full min-w-12 rounded-r-full text-xl text-[#7A7369] hover:bg-[#E2DACF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#849CA9]">+</button>
                        </div>
                        <button
                            type="button"
                            onClick={handleAddToCart}
                            disabled={outOfStock || adding || status === "initializing" || status === "error"}
                            className="detail-buy-button min-h-13 flex-1 rounded-full px-7 py-3 text-sm font-bold text-white"
                        >
                            {outOfStock ? "Hết hàng" : adding ? "Đang thêm..." : "Thêm vào giỏ hàng"}
                        </button>
                    </div>

                    {product.completionTime && product.completionTime !== "Liên hệ cửa hàng" && (
                        <p className="mt-3 text-sm text-[#6F675D]">Thời gian hoàn thiện: {product.completionTime}</p>
                    )}
                    <ul className="detail-purchase-notes" aria-label="Thông tin mua hàng">
                        <li>
                            <span className="detail-note-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h11v11H3zM14 10h4l3 4v3h-7" /><circle cx="7" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></svg></span>
                            <div><strong>Giao hàng toàn quốc</strong><p>Phí vận chuyển tính theo địa chỉ</p></div>
                        </li>
                        <li>
                            <span className="detail-note-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 8V5H5a2 2 0 0 0 0 4h15v11H5a2 2 0 0 1-2-2V7" /><path d="M20 12h-5v5h5" /><path d="M17 14.5h.01" /></svg></span>
                            <div><strong>Thanh toán linh hoạt</strong><p>VietQR hoặc thanh toán khi nhận hàng</p></div>
                        </li>
                        <li>
                            <span className="detail-note-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 19 2-6L18 2l4 4-11 11-6 2Z" /><path d="m16 4 4 4M6 18c-4 0-4 4 0 4h7c5 0 5-6 1-6" /></svg></span>
                            <div><strong>Làm thủ công</strong><p>Mỗi sản phẩm được thêu và hoàn thiện bằng tay</p></div>
                        </li>
                    </ul>

                    {message?.type === "error" && <p className="mt-4 text-center text-sm text-[#D48A7A]">{message.text}</p>}
                </div>
            </section>

            <section id="product-reviews" className={`detail-reviews scroll-mt-28 border-t border-[#D5C9B9]/70 ${reviewCount <= 2 ? "detail-reviews--compact" : "pt-12"}`} data-reviews-section aria-labelledby="reviews-title">
                <div className="grid items-start gap-9 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
                    <div>
                        <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#849CA9]">Cảm nhận khách hàng</span>
                        <h2 id="reviews-title" className="mt-3 font-serif text-3xl text-[#332E29]">Đánh giá sản phẩm</h2>
                        {!reviewState.loading && !reviewState.loadError && reviewCount > 0 && (
                            <div className="detail-review-score soft-raised mt-6 rounded-3xl border border-white/55 bg-[#F3EFEB]/72 px-5 py-6">
                                <p className="detail-review-average font-serif text-5xl text-[#332E29]">{Number(reviewState.summary.averageRating).toFixed(1)}</p>
                                <div className="mt-2"><Stars rating={reviewState.summary.averageRating} /></div>
                                <p className="mt-2 text-sm text-[#7A7369]">Từ {reviewCount} đánh giá</p>
                            </div>
                        )}
                    </div>

                    <div className="min-w-0">
                        {reviewState.loading && <div className="min-h-40 animate-pulse rounded-3xl bg-[#E2DACF]/55" aria-label="Đang tải đánh giá" />}

                        {reviewState.loadError && (
                            <div className="rounded-3xl border border-[#D48A7A]/25 bg-[#F3EFEB]/55 px-6 py-10 text-center">
                                <p className="font-serif text-xl text-[#332E29]">Chưa thể tải đánh giá</p>
                                <p className="mt-2 text-sm text-[#7A7369]">Vui lòng kiểm tra kết nối và thử lại.</p>
                                <button type="button" onClick={() => reviewSession.load(id, status === "authenticated")} className="mt-5 rounded-full border border-[#849CA9]/55 px-5 py-2.5 text-sm font-semibold text-[#849CA9] hover:bg-[#849CA9] hover:text-white">Thử lại</button>
                            </div>
                        )}

                        {!reviewState.loading && !reviewState.loadError && reviewState.eligibility?.eligible && (
                            <div className="mb-8 rounded-3xl border border-[#D5C9B9]/70 bg-[#F3EFEB]/55 p-5 sm:p-7">
                                <ReviewEditor
                                    key={reviewState.eligibility.review?.id || "new-review"}
                                    productId={product.id}
                                    productName={product.name}
                                    existingReview={reviewState.eligibility.review}
                                    onSaved={() => reviewSession.load(product.id, true)}
                                />
                            </div>
                        )}

                        {!reviewState.loading && !reviewState.loadError && reviewState.eligibilityError && (
                            <div className="mb-6 flex flex-col items-start justify-between gap-3 border-b border-[#D5C9B9]/70 pb-5 text-sm text-[#7A7369] sm:flex-row sm:items-center">
                                <span>Chưa thể kiểm tra quyền đánh giá của bạn lúc này.</span>
                                <button type="button" onClick={() => reviewSession.load(id, true)} className="font-semibold text-[#849CA9] hover:text-[#332E29]">Thử lại</button>
                            </div>
                        )}

                        {!reviewState.loading && !reviewState.loadError && reviewState.reviews.length === 0 ? (
                            <p className="py-3 text-sm leading-6 text-[#6F675D]">Chưa có đánh giá nào. Hãy là người đầu tiên chia sẻ cảm nhận sau khi mua hàng.</p>
                        ) : (
                            <div className="divide-y divide-[#D5C9B9]/70 border-y border-[#D5C9B9]/70">
                                {reviewState.reviews.map((review) => (
                                    <article key={review.id} className="detail-review-item py-6 first:pt-5 last:pb-5">
                                        <div className="flex items-start justify-between gap-4">
                                            <div>
                                                <p className="text-base font-semibold text-[#332E29]">{review.reviewerName}</p>
                                                <div className="mt-1"><Stars rating={review.rating} /></div>
                                            </div>
                                            <time className="text-sm text-[#A39B8F]">{formatReviewDate(review.createdAt)}</time>
                                        </div>
                                        {review.comment && <p className="mt-4 whitespace-pre-wrap text-base leading-7 text-[#7A7369]">{review.comment}</p>}
                                    </article>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </section>

            <section className="border-t border-[#D5C9B9]/70 pt-12" aria-labelledby="related-products-title">
                <div className="mb-8">
                    <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#849CA9]">Dành cho bạn</span>
                    <h2 id="related-products-title" className="mt-3 font-serif text-3xl text-[#332E29] sm:text-4xl">Gợi ý cho bạn</h2>
                </div>
                {recommendationLoading ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-label="Đang tải sản phẩm gợi ý">
                        {[0, 1, 2, 3].map((item) => <div key={item} className="aspect-[4/6] animate-pulse rounded-t-[3.5rem] rounded-b-2xl bg-[#E2DACF]/60" />)}
                    </div>
                ) : recommendationError ? (
                    <div className="rounded-3xl border border-[#D5C9B9] px-6 py-10 text-center text-sm text-[#7A7369]">
                        Chưa thể tải sản phẩm gợi ý.
                        <button type="button" onClick={() => setRecommendationRetry((value) => value + 1)} className="ml-3 font-semibold text-[#849CA9] underline underline-offset-4">Thử lại</button>
                    </div>
                ) : recommendations.length === 0 ? (
                    <p className="rounded-3xl border border-dashed border-[#D5C9B9] px-6 py-10 text-center text-sm text-[#7A7369]">Chưa có sản phẩm phù hợp để gợi ý.</p>
                ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:gap-8">
                        {recommendations.filter((item) => item?.id && item.id !== product.id).map((item) => <ProductCard key={item.id} product={item} />)}
                    </div>
                )}
            </section>
        </main>
    );
};

export default ProductDetail;
