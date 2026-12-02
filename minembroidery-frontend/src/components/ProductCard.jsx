import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function ProductCard({ product }) {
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
            className="group product-catalogue-card soft-raised flex h-full cursor-pointer flex-col overflow-hidden rounded-t-[3.5rem] rounded-b-[1.25rem] border bg-[#F3EFEB]/90 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-[#849CA9]/45 hover:shadow-[10px_14px_28px_rgba(80,70,60,0.13),_-4px_-4px_12px_rgba(255,255,255,0.66)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] focus-visible:ring-offset-4 focus-visible:ring-offset-[#EBE7E0]"
        >
            <div className="soft-inset relative m-1.5 mb-0 aspect-[4/5] overflow-hidden rounded-t-[3.15rem] rounded-b-xl bg-[#E2DACF]">
                {product.mainImage && failedImage !== product.mainImage ? (
                    <img
                        src={product.mainImage}
                        alt={product.name}
                        className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.035]"
                        onError={() => setFailedImage(product.mainImage)}
                    />
                ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[linear-gradient(145deg,#F3EFEB,#E2DACF)] px-6 text-center">
                        <span className="font-serif text-sm tracking-[0.18em] text-[#7A7369]">MIN EMBROIDERY</span>
                    </div>
                )}

                <div className="absolute left-4 top-4 flex flex-wrap gap-2">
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

            <div className="flex flex-1 flex-col px-4 pb-5 pt-4 sm:px-5">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#849CA9]">
                    {categoryName}
                </span>
                <h3 className="mt-2 line-clamp-2 min-h-12 font-sans text-base font-semibold leading-6 text-[#332E29] transition-colors group-hover:text-[#627F8C] sm:text-lg">
                    {product.name || "Tác phẩm nghệ thuật"}
                </h3>

                <div className="mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-1 pt-4">
                    <span className="text-base font-bold text-[#332E29]">
                        {displayPrice?.toLocaleString("vi-VN")}đ
                    </span>
                    {hasDiscount && (
                        <span className="text-sm text-[#A39B8F] line-through">
                            {product.price?.toLocaleString("vi-VN")}đ
                        </span>
                    )}
                </div>
            </div>
        </article>
    );
}
