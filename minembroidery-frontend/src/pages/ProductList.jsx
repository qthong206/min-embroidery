import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import FilterSelect from "../components/FilterSelect";
import ProductCard from "../components/ProductCard";
import { useProductFilter } from "../hooks/useProductFilter";

const ProductList = () => {
    const {
        categories, categoryCounts, totalCount,
        sort, setSort, price, setPrice,
        selectedCategory, setSelectedCategory,
        keyword, setKeyword,
        loading, error, retry, filteredProducts,
    } = useProductFilter();

    const tabsRef = useRef(null);
    const searchRef = useRef(null);
    const [searchParams, setSearchParams] = useSearchParams();
    useEffect(() => {
        if (searchParams.get("focus") !== "search") return;
        searchRef.current?.focus({ preventScroll: true });
        const next = new URLSearchParams(searchParams);
        next.delete("focus");
        setSearchParams(next, { replace: true });
    }, [searchParams, setSearchParams]);
    useEffect(() => {
        tabsRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({
            inline: "center", block: "nearest",
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
    }, [selectedCategory, categories]);

    return (
        <main className="catalogue-page craft-paper mx-auto flex w-full max-w-[96rem] flex-1 flex-col px-4 pb-24 pt-24 sm:px-6 lg:px-10">
            <section className="mb-6 border-b border-[#D5C9B9]/65 pb-5 pt-2 sm:mb-8" aria-label="Tìm kiếm và lọc sản phẩm">
                <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="relative w-full min-w-0 sm:w-[40%]">
                        <label htmlFor="product-search" className="sr-only">Tìm sản phẩm</label>
                        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A7369]">
                            <circle cx="8.5" cy="8.5" r="5.5" />
                            <path d="m13 13 4 4" />
                        </svg>
                        <input
                            ref={searchRef}
                            id="product-search"
                            type="search"
                            value={keyword}
                            onChange={(event) => setKeyword(event.target.value)}
                            maxLength={100}
                            placeholder="Tìm sản phẩm..."
                            className="h-11 w-full rounded-full border border-[#D5C9B9] bg-[#F3EFEB]/75 py-2 pl-10 pr-9 text-sm text-[#332E29] placeholder-[#A39B8F] [&::-webkit-search-cancel-button]:hidden transition-colors focus:border-[#849CA9] focus:outline-none focus:ring-2 focus:ring-[#849CA9]/20"
                        />
                        {keyword && (
                            <button type="button" onClick={() => setKeyword("")} aria-label="Xóa từ khóa" className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-lg text-[#7A7369] hover:bg-[#E2DACF] hover:text-[#332E29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9]">×</button>
                        )}
                    </div>

                    <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
                        <FilterSelect label="Sắp xếp" value={sort} onChange={setSort} options={[
                            { value: "original", label: "Mặc định" },
                            { value: "price-asc", label: "Giá tăng dần" },
                            { value: "price-desc", label: "Giá giảm dần" },
                        ]} />
                        <FilterSelect label="Mức giá" value={price} onChange={setPrice} options={[
                            { value: "all", label: "Mọi mức giá" },
                            { value: "under100", label: "Dưới 100k" },
                            { value: "100to300", label: "100–300k" },
                            { value: "over300", label: "Trên 300k" },
                        ]} />
                    </div>
                </div>
                <div ref={tabsRef} className="hide-scroll mt-[18px] flex min-w-0 flex-nowrap gap-1 overflow-x-auto whitespace-nowrap" aria-label="Danh mục sản phẩm">
                        <button
                            type="button"
                            onClick={() => setSelectedCategory("Tất cả")}
                            aria-pressed={selectedCategory === "Tất cả"}
                            className={`min-h-11 flex-shrink-0 border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${selectedCategory === "Tất cả" ? "border-[#849CA9] text-[#332E29]" : "border-transparent text-[#7A7369] hover:border-[#D5C9B9] hover:text-[#332E29]"}`}
                        >
                            Tất cả <span className="ml-1 text-xs font-normal text-[#6F5847]">({totalCount})</span>
                        </button>
                        {categories.map((category) => (
                            <button
                                type="button"
                                key={category.id}
                                onClick={() => setSelectedCategory(category.name)}
                                aria-pressed={selectedCategory === category.name}
                                className={`min-h-11 flex-shrink-0 border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${selectedCategory === category.name ? "border-[#849CA9] text-[#332E29]" : "border-transparent text-[#7A7369] hover:border-[#D5C9B9] hover:text-[#332E29]"}`}
                            >
                                {category.name}
                                <span className="ml-1 text-xs font-normal text-[#6F5847]">({categoryCounts.get(category.id) || 0})</span>
                            </button>
                        ))}
                </div>
            </section>

            <section aria-labelledby="product-results-title">
                <div className="mb-6 flex flex-col gap-2 border-b border-[#D5C9B9]/65 pb-4 sm:mb-8 sm:flex-row sm:items-baseline sm:justify-between">
                    <h1 id="product-results-title" className="font-serif text-2xl font-semibold text-[#332E29] sm:text-3xl">
                        {selectedCategory === "Tất cả" ? "Tất cả sản phẩm" : selectedCategory}
                    </h1>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#7A7369]">
                        {keyword && <p>Kết quả cho “<strong className="font-semibold text-[#332E29]">{keyword}</strong>”</p>}
                        <span className="font-medium">{filteredProducts.length} sản phẩm</span>
                    </div>
                </div>

                {loading ? (
                    <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4" aria-label="Đang tải sản phẩm">
                        {[0, 1, 2, 3].map((item) => <div key={item} className="aspect-[3/4] animate-pulse rounded-t-[3.5rem] rounded-b-[28px] bg-[#E2DACF]/65" />)}
                        <p className="sr-only">Đang tải sản phẩm...</p>
                    </div>
                ) : error ? (
                    <div className="flex min-h-72 flex-col items-center justify-center rounded-3xl border border-[#D48A7A]/30 bg-[#F3EFEB]/55 px-6 text-center">
                        <h3 className="font-serif text-2xl text-[#332E29]">Chưa thể tải sản phẩm</h3>
                        <p className="mt-3 max-w-md text-sm leading-6 text-[#7A7369]">{error}</p>
                        <button type="button" onClick={retry} className="mt-6 rounded-full bg-[#849CA9] px-6 py-3 text-sm font-semibold text-white hover:bg-[#70A1B7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] focus-visible:ring-offset-4">Thử lại</button>
                    </div>
                ) : filteredProducts.length === 0 ? (
                    <div className="flex min-h-72 flex-col items-center justify-center rounded-3xl border border-dashed border-[#D5C9B9] px-6 text-center">
                        <h3 className="font-serif text-2xl text-[#332E29]">Không tìm thấy sản phẩm phù hợp.</h3>
                        <p className="mt-2 text-sm text-[#7A7369]">Hãy thử từ khóa khác hoặc chọn một bộ sưu tập khác.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
                        {filteredProducts.filter((product) => product?.id).map((product) => (
                            <ProductCard key={product.id} product={product} showCategory={selectedCategory === "Tất cả"} />
                        ))}
                    </div>
                )}
            </section>
        </main>
    );
};

export default ProductList;
