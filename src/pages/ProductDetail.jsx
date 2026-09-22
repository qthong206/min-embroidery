import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { apiError } from "../services/apiError";
import api from "../services/api";
import { useCart } from "../contexts/CartContext";
import { useAuth } from "../contexts/AuthContext";
import ReviewEditor from "../components/ReviewEditor";
import { reviewApi } from "../services/reviewApi";
import { createReviewSession } from "../services/createReviewSession";

function formatReviewDate(value) {
    if (!value) return "";
    return new Date(value).toLocaleDateString("vi-VN");
}

function Stars({ rating }) {
    return <span className="text-[#D59A45]" aria-label={`${rating} trên 5 sao`}>{"★".repeat(rating)}<span className="text-[#C8C0B5]">{"★".repeat(5 - rating)}</span></span>;
}

const ProductDetail = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { addToCart } = useCart();
    const { status, user } = useAuth();
    const location = useLocation();

    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [quantity, setQuantity] = useState(1);
    const [activeImage, setActiveImage] = useState(null);
    const [adding, setAdding] = useState(false);
    const [message, setMessage] = useState(null);
    const [reviewSession] = useState(() => createReviewSession({ reviewService: reviewApi, normalizeError: apiError }));
    const [reviewState, setReviewState] = useState(reviewSession.getSnapshot());

    useEffect(() => {
        setLoading(true);
        api.get(`/products/${id}`)
            .then((res) => {
                setProduct(res.data);
                setActiveImage(res.data.mainImage);
            })
            .catch((err) => console.error("Lỗi tải sản phẩm:", apiError(err).code))
            .finally(() => setLoading(false));
    }, [id]);

    useEffect(() => {
        const unsubscribe = reviewSession.subscribe(() => setReviewState(reviewSession.getSnapshot()));
        const canReview = status === "authenticated" && user?.role === "USER";
        reviewSession.load(id, canReview);
        return unsubscribe;
    }, [id, status, user?.role, reviewSession]);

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
            setMessage({ type: "success", text: "Đã thêm vào giỏ hàng." });
        } catch (err) {
            const text = apiError(err).message;
            setMessage({ type: "error", text });
        } finally {
            setAdding(false);
        }
    };

    /* ── Loading ── */
    if (loading) {
        return (
            <div className="pt-28 h-96 flex flex-col items-center justify-center text-[#7A7369] gap-2 font-serif italic">
                <div className="w-8 h-8 border-2 border-[#849CA9] border-t-transparent rounded-full animate-spin" />
                <p>Đang tải sản phẩm...</p>
            </div>
        );
    }

    /* ── Not found ── */
    if (!product) {
        return (
            <div className="pt-28 flex flex-col items-center justify-center gap-4 py-20">
                <p className="text-sm text-[#A39B8F] italic">Không tìm thấy sản phẩm.</p>
                <button
                    onClick={() => navigate("/products")}
                    className="bg-[#849CA9] text-white text-sm px-6 py-2.5 rounded-xl hover:bg-[#70A1B7] transition-colors"
                >
                    Quay lại danh sách
                </button>
            </div>
        );
    }

    const hasDiscount = product.enableDiscount && product.discountPercent > 0;
    const displayPrice = hasDiscount
        ? product.price * (1 - product.discountPercent / 100)
        : product.price;
    const outOfStock = product.stock <= 0;
    const allImages = [product.mainImage, ...(product.subImages || [])].filter(Boolean);

    return (
        <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[90rem] w-full mx-auto flex flex-col gap-12 animate-fadeIn">

            {/* Back link */}
            <button
                onClick={() => navigate(-1)}
                className="text-sm text-[#A39B8F] hover:text-[#849CA9] transition-colors flex items-center gap-2 font-medium w-fit"
            >
                <span>‹</span> Quay lại
            </button>

            {/* ── OUTER ARCHED VAULT ── */}
            <div className="w-full rounded-t-[7rem] rounded-b-[3rem] sm:rounded-t-[10rem] sm:rounded-b-[4rem] p-[14px] sm:p-[22px] bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
                shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)] relative">

                {/* Gloss overlay */}
                <div className="absolute inset-0 bg-gradient-to-tr from-[#DED9D0]/30 via-transparent to-white/40 pointer-events-none" style={{ borderRadius: 'inherit' }} />

                {/* ── INNER ALCOVE ── */}
                <div className="w-full bg-[#ECE8E1] rounded-t-[6rem] rounded-b-[2.5rem] sm:rounded-t-[8.5rem] sm:rounded-b-[3.5rem] relative overflow-hidden
                    shadow-[inset_25px_25px_45px_rgba(125,115,100,0.40),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 px-6 sm:px-10 xl:px-16 pt-14 sm:pt-20 pb-12 relative z-10">

                        {/* ── LEFT: ARTWORK FRAME + THUMBNAILS ── */}
                        <div className="flex flex-col items-center gap-6">

                            {/* Arched artwork niche */}
                            <div className="w-full max-w-[420px] aspect-[4/5.4] bg-[#EBE7E0]
                                rounded-t-[12rem] rounded-b-[2.5rem]
                                p-[10px]
                                shadow-[inset_4px_6px_10px_rgba(0,0,0,0.03),inset_2px_2px_4px_rgba(255,255,255,0.9),inset_-2px_-2px_4px_rgba(170,160,150,0.3)]
                                relative overflow-hidden">

                                <div className="w-full h-full bg-[#E2DACF] relative
                                    rounded-t-[11.3rem] rounded-b-[1.8rem]
                                    flex items-center justify-center overflow-hidden
                                    shadow-[inset_18px_12px_0_0_rgba(185,175,160,0.7),inset_35px_20px_35px_-10px_rgba(110,100,90,0.4),inset_-4px_-4px_8px_rgba(255,255,255,0.5)]">

                                    {/* Shadow layers for depth */}
                                    <div className="absolute top-0 inset-x-0 h-1/3 bg-gradient-to-b from-black/5 via-transparent to-transparent pointer-events-none rounded-t-[11.3rem]" />
                                    <div className="absolute top-0 left-0 w-5 h-full bg-gradient-to-r from-black/15 via-transparent to-transparent pointer-events-none" />

                                    <img
                                        src={activeImage || product.mainImage}
                                        alt={product.name}
                                        className="w-[82%] max-h-[88%] object-contain drop-shadow-[5px_15px_20px_rgba(0,0,0,0.3)] relative z-10"
                                        onError={(e) => { e.target.src = "https://placehold.co/500x625?text=MIN+EMBROIDERY"; }}
                                    />
                                </div>
                            </div>

                            {/* Thumbnail strip */}
                            {allImages.length > 1 && (
                                <div className="flex gap-3 justify-center flex-wrap">
                                    {allImages.map((img, idx) => (
                                        <button
                                            key={idx}
                                            onClick={() => setActiveImage(img)}
                                            className={`w-16 h-16 rounded-2xl overflow-hidden border-[3px] transition-all duration-300 ${activeImage === img ? "border-[#849CA9] scale-105 shadow-md" : "border-white shadow-sm opacity-60 hover:opacity-100"}`}
                                        >
                                            <img src={img} alt="" className="w-full h-full object-cover" />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* ── RIGHT: INFO PANEL ── */}
                        <div className="w-full max-w-[500px] mx-auto lg:mx-0 bg-[#EBE7E0] rounded-[3rem] p-[10px]
                            shadow-[inset_4px_6px_10px_rgba(0,0,0,0.03),inset_2px_2px_4px_rgba(255,255,255,0.9),inset_-2px_-2px_4px_rgba(170,160,150,0.3)]">

                            <div className="w-full h-full bg-[#E2DACF] rounded-[2.4rem] px-7 pt-12 pb-8 flex flex-col gap-5 relative
                                shadow-[inset_18px_12px_0_0_rgba(185,175,160,0.7),inset_35px_20px_35px_-10px_rgba(110,100,90,0.4),inset_-4px_-4px_8px_rgba(255,255,255,0.5)]">

                                {/* Decorative dots */}
                                <div className="absolute top-5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 opacity-35">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#849CA9]" />
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#A39B8F]" />
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#DED9D0]" />
                                </div>

                                {/* Category + badges */}
                                <div className="flex flex-col items-center gap-2">
                                    <span className="text-[10px] text-[#A39B8F] uppercase tracking-[0.2em] font-medium">
                                        {product.categoryName}
                                    </span>
                                    <div className="flex gap-2">
                                        {product.isNew && (
                                            <span className="bg-[#849CA9] text-white text-[9px] font-bold px-2.5 py-0.5 rounded-sm uppercase tracking-widest">Mới</span>
                                        )}
                                        {hasDiscount && (
                                            <span className="bg-[#D48A7A] text-white text-[9px] font-bold px-2.5 py-0.5 rounded-sm">-{product.discountPercent}%</span>
                                        )}
                                    </div>
                                </div>

                                {/* Title */}
                                <h1 className="font-serif text-2xl sm:text-3xl text-[#332E29] leading-tight text-center drop-shadow-sm">
                                    {product.name}
                                </h1>

                                {/* Price pill */}
                                <div className="inline-flex items-baseline gap-3 bg-[#FDFCFB] border border-white px-6 py-2.5 rounded-full shadow-md self-center">
                                    <span className="text-2xl font-bold font-mono text-[#849CA9] tracking-tight">
                                        {displayPrice.toLocaleString("vi-VN")}đ
                                    </span>
                                    {hasDiscount && (
                                        <span className="text-sm text-[#A39B8F] line-through font-mono">
                                            {product.price.toLocaleString("vi-VN")}đ
                                        </span>
                                    )}
                                </div>

                                {/* Description */}
                                {product.description && (
                                    <p className="text-xs sm:text-sm text-[#7A7369] leading-relaxed italic text-center px-2 opacity-90">
                                        {product.description}
                                    </p>
                                )}

                                {/* Specs grid */}
                                <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm text-[#332E29] pt-2 border-t border-[#DED9D0]/50">
                                    <div>
                                        <span className="text-[10px] text-[#A39B8F] uppercase tracking-wide block mb-0.5">Kích thước</span>
                                        <span className="text-sm font-medium">{product.sizeOptionName || product.size || "—"}</span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-[#A39B8F] uppercase tracking-wide block mb-0.5">Hoàn thiện</span>
                                        <span className="text-sm font-medium text-[#849CA9]">{product.completionTime || "Liên hệ"}</span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-[#A39B8F] uppercase tracking-wide block mb-0.5">Tồn kho</span>
                                        <span className={`text-sm font-medium ${outOfStock ? "text-[#D48A7A]" : "text-[#7A7369]"}`}>
                                            {outOfStock ? "Hết hàng" : `Còn ${product.stock} sản phẩm`}
                                        </span>
                                    </div>
                                </div>

                                {/* Qty + Add to cart */}
                                <div className="flex gap-3 mt-auto pt-3 border-t border-[#DED9D0]/50">
                                    {/* Quantity stepper */}
                                    <div className="bg-white border border-[#DED9D0] rounded-2xl flex items-center shadow-md overflow-hidden h-12 flex-shrink-0">
                                        <button
                                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                            className="px-4 h-full text-lg text-[#7A7369] hover:bg-[#F3EFEB] transition-colors"
                                        >
                                            −
                                        </button>
                                        <span className="px-2 text-sm font-bold font-mono w-8 text-center text-[#332E29]">
                                            {quantity}
                                        </span>
                                        <button
                                            onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                                            className="px-4 h-full text-lg text-[#7A7369] hover:bg-[#F3EFEB] transition-colors"
                                        >
                                            +
                                        </button>
                                    </div>

                                    {/* Add to cart */}
                                    <button
                                        onClick={handleAddToCart}
                                        disabled={outOfStock || adding || status === "initializing" || status === "error"}
                                        className="flex-1 h-12 bg-[#849CA9] hover:bg-[#70A1B7] text-white font-bold text-xs sm:text-sm rounded-2xl transition-all shadow-[0_8px_15px_rgba(132,156,169,0.25)] hover:shadow-[0_12px_20px_rgba(132,156,169,0.35)] disabled:opacity-50 disabled:cursor-not-allowed uppercase tracking-wider"
                                    >
                                        {outOfStock ? "Hết hàng" : adding ? "Đang thêm..." : "Thêm vào giỏ"}
                                    </button>
                                </div>

                                {/* Feedback message */}
                                {message && (
                                    <p className={`text-sm text-center ${message.type === "success" ? "text-[#849CA9]" : "text-[#D48A7A]"}`}>
                                        {message.text}
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── REVIEWS ── */}
            <div className="flex flex-col gap-5 border-t border-[#DED9D0]/50 pt-10 max-w-3xl mx-auto w-full" data-reviews-section>
                <div className="text-center">
                    <h2 className="text-xl font-serif text-[#332E29]">Đánh giá sản phẩm</h2>
                    {!reviewState.loading && !reviewState.loadError && (
                        <p className="mt-2 text-sm text-[#7A7369]">
                            <span className="text-[#D59A45] text-lg">★</span>{" "}
                            <strong>{Number(reviewState.summary.averageRating || 0).toFixed(1)}</strong>
                            {` · ${reviewState.summary.reviewCount || 0} đánh giá`}
                        </p>
                    )}
                </div>

                {reviewState.loading && <p className="text-center text-sm text-[#A39B8F] italic">Đang tải đánh giá...</p>}
                {reviewState.loadError && <p className="text-center text-sm text-[#D48A7A]">{reviewState.loadError}</p>}

                {!reviewState.loading && !reviewState.loadError && reviewState.eligibility?.eligible && (
                    <div className="rounded-3xl bg-[#F3EFEB] border border-white/70 p-5 shadow-sm">
                        <ReviewEditor
                            key={reviewState.eligibility.review?.id || "new-review"}
                            productId={product.id}
                            productName={product.name}
                            existingReview={reviewState.eligibility.review}
                            onSaved={() => reviewSession.load(product.id, true)}
                        />
                    </div>
                )}

                {!reviewState.loading && !reviewState.loadError && reviewState.reviews.length === 0 ? (
                    <div className="h-28 flex items-center justify-center text-[#A39B8F] italic text-sm bg-[#F3EFEB]/60 rounded-3xl
                        shadow-[inset_4px_4px_10px_rgba(0,0,0,0.04),inset_-4px_-4px_10px_rgba(255,255,255,0.8)]">
                        Chưa có đánh giá nào cho sản phẩm này.
                    </div>
                ) : (
                    <div className="space-y-3">
                        {reviewState.reviews.map((review) => (
                            <article key={review.id} className="rounded-2xl bg-[#F3EFEB]/70 border border-white/70 p-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <p className="font-semibold text-sm text-[#332E29]">{review.reviewerName}</p>
                                        <Stars rating={review.rating} />
                                    </div>
                                    <time className="text-[11px] text-[#A39B8F]">{formatReviewDate(review.createdAt)}</time>
                                </div>
                                {review.comment && <p className="mt-2 text-sm text-[#7A7369] whitespace-pre-wrap">{review.comment}</p>}
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProductDetail;
