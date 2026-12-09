import { useState } from "react";
import { Link } from "react-router-dom";

export default function CategoryCard({ category, index, fallbackImage }) {
    const [failedImages, setFailedImages] = useState([]);
    const imageUrl = fallbackImage && !failedImages.includes(fallbackImage) ? fallbackImage : null;

    return (
        <Link
            to={`/products?category=${encodeURIComponent(category.name)}`}
            className="category-card group relative flex h-52 overflow-hidden rounded-3xl bg-sage p-5 text-left text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage focus-visible:ring-offset-4 sm:h-56 sm:p-7"
        >
            {imageUrl && (
                <img
                    src={imageUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailedImages((failed) => [...failed, imageUrl])}
                    className="category-card-image absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:scale-100 motion-reduce:transition-none"
                />
            )}
            <span className="category-card-overlay absolute inset-0" aria-hidden="true" />
            <span className="relative flex w-full flex-col justify-between">
                <span className="self-start rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold tracking-[0.18em] text-white backdrop-blur-sm">{String(index + 1).padStart(2, "0")}</span>
                <span className="relative">
                    <span className="category-card-title relative font-serif text-xl [text-shadow:0_1px_10px_rgb(0_0_0/35%)] sm:text-2xl">{category.name}</span>
                    <span className="category-card-cta relative mt-2 block text-sm text-white/95">Khám phá bộ sưu tập <span aria-hidden="true">→</span></span>
                </span>
            </span>
        </Link>
    );
}
