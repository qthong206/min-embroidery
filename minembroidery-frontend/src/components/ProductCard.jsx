import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function ProductCard({ product, showCategory = true }) {
    const navigate = useNavigate();
    const [failedImage, setFailedImage] = useState(null);

    if (!product) return null;

    const hasDiscount = product.enableDiscount && product.discountPercent > 0;
    const displayPrice = hasDiscount ? product.price * (1 - product.discountPercent / 100) : product.price;
    const categoryName = product.categoryName || "Tác phẩm";
    const openProduct = () => navigate(`/product/${product.id}`, { state: { product } });

    return (
        <article
            tabIndex={0}
            role="link"
            aria-label={`Xem ${product.name}`}
            onClick={openProduct}
            onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openProduct();
                }
            }}
            className="card group product-catalogue-card flex h-full cursor-pointer flex-col focus-visible:outline-none"
        >
            <div className="card-shell flex flex-1 flex-col">
                <div className="frame">
                    <div className="niche relative aspect-[4/5] shrink-0 overflow-hidden rounded-t-[9999px] rounded-b-none bg-[#E2DACF]">
                        {product.mainImage && failedImage !== product.mainImage ? (
                            <img
                                src={product.mainImage}
                                alt={product.name}
                                className="h-full w-full object-cover"
                                loading="lazy"
                                decoding="async"
                                onError={() => setFailedImage(product.mainImage)}
                            />
                        ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[linear-gradient(145deg,#F3EFEB,#E2DACF)] px-6 text-center">
                                <span className="font-serif text-sm tracking-[0.18em] text-[#7A7369]">MIN EMBROIDERY</span>
                            </div>
                        )}

                        <div className="absolute inset-x-0 top-5 z-10 flex flex-wrap justify-center gap-2 px-5">
                            {product.stock != null && product.stock <= 0 && (
                                <span className="rounded-full bg-[#6F675D]/90 px-2.5 py-1 text-xs font-semibold text-white">Hết hàng</span>
                            )}
                            {product.isNew && (
                                <span className="rounded-full bg-[#849CA9] px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-white">
                                    Mới
                                </span>
                            )}
                            {hasDiscount && (
                                <span className="rounded-full bg-[#D48A7A] px-2.5 py-1 text-xs font-semibold text-white">
                                    -{product.discountPercent}%
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="plaque flex flex-1 flex-col">
                    {showCategory && <span className="plaque-category">
                        {categoryName}
                    </span>}
                    <h3 className="plaque-title line-clamp-2 font-sans text-base font-semibold text-[#332E29] transition-colors group-hover:text-[#4F6875] group-focus-visible:text-[#4F6875] motion-reduce:transition-none sm:text-lg">
                        {product.name || "Tác phẩm nghệ thuật"}
                    </h3>

                    <div className="plaque-pricing mt-auto">
                        <div className="plaque-price-values inline-flex flex-wrap items-baseline gap-x-2 gap-y-1">
                            <span className="text-base font-bold text-[#332E29]">
                                {displayPrice?.toLocaleString("vi-VN")}đ
                            </span>
                            {hasDiscount && (
                                <span className="text-xs text-[#5C544A] line-through sm:text-sm">
                                    {product.price?.toLocaleString("vi-VN")}đ
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </article>
    );
}
