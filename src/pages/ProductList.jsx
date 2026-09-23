import ProductCard from "../components/ProductCard";
import { useProductFilter } from "../hooks/useProductFilter";

const ProductList = () => {
    const {
        categories,
        selectedCategory, setSelectedCategory,
        keyword, setKeyword,
        loading, error, retry, filteredProducts,
    } = useProductFilter();

    return (
        <main className="catalogue-page craft-paper mx-auto flex w-full max-w-[96rem] flex-1 flex-col px-4 pb-24 pt-28 sm:px-6 lg:px-10">
            <header className="border-b border-[#D5C9B9]/70 pb-9 pt-6 sm:pb-11 sm:pt-10">
                <span className="text-xs font-bold uppercase tracking-[0.3em] text-[#849CA9]">Sản phẩm</span>
                <div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <h1 className="font-serif text-[clamp(2.5rem,5vw,4.75rem)] leading-none tracking-[-0.02em] text-[#332E29]">Bộ sưu tập thủ công</h1>
                        <p className="mt-4 max-w-2xl text-base leading-7 text-[#7A7369]">Tìm một món quà mang dấu ấn riêng hoặc điểm nhấn ấm áp cho không gian của bạn.</p>
                    </div>
                    <span className="text-sm font-medium text-[#7A7369]">{filteredProducts.length} sản phẩm</span>
                </div>
            </header>

            <section className="craft-surface my-7 rounded-3xl px-4 py-5 sm:px-6" aria-label="Tìm kiếm và lọc sản phẩm">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="relative w-full lg:max-w-md">
                        <label htmlFor="product-search" className="sr-only">Tìm sản phẩm</label>
                        <input
                            id="product-search"
                            type="search"
                            value={keyword}
                            onChange={(event) => setKeyword(event.target.value)}
                            maxLength={100}
                            placeholder="Tìm sản phẩm..."
                            className="min-h-12 w-full rounded-full border border-[#D5C9B9] bg-[#F3EFEB]/75 py-3 pl-5 pr-12 text-base text-[#332E29] placeholder-[#A39B8F] transition-colors focus:border-[#849CA9] focus:outline-none focus:ring-2 focus:ring-[#849CA9]/20"
                        />
                        {keyword && (
                            <button type="button" onClick={() => setKeyword("")} aria-label="Xóa từ khóa" className="absolute right-4 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-lg text-[#7A7369] hover:bg-[#E2DACF] hover:text-[#332E29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9]">×</button>
                        )}
                    </div>

                    <div className="hide-scroll -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Danh mục sản phẩm">
                        <button
                            type="button"
                            onClick={() => setSelectedCategory("Tất cả")}
                            aria-pressed={selectedCategory === "Tất cả"}
                            className={`min-h-11 flex-shrink-0 border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${selectedCategory === "Tất cả" ? "border-[#849CA9] text-[#332E29]" : "border-transparent text-[#7A7369] hover:border-[#D5C9B9] hover:text-[#332E29]"}`}
                        >
                            Tất cả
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
                                {category.isNew && <span className="ml-2 text-xs font-bold uppercase text-[#D48A7A]">Mới</span>}
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            <section className="pt-10" aria-labelledby="product-results-title">
                <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
                    <h2 id="product-results-title" className="font-serif text-3xl text-[#332E29] sm:text-4xl">
                        {selectedCategory === "Tất cả" ? "Tất cả sản phẩm" : selectedCategory}
                    </h2>
                    {keyword && <p className="text-sm text-[#7A7369]">Kết quả cho “<strong className="font-semibold text-[#332E29]">{keyword}</strong>”</p>}
                </div>

                {loading ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:gap-8" aria-label="Đang tải sản phẩm">
                        {[0, 1, 2, 3].map((item) => <div key={item} className="aspect-[4/6] animate-pulse rounded-t-[3.5rem] rounded-b-2xl bg-[#E2DACF]/65" />)}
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
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:gap-8">
                        {filteredProducts.filter((product) => product?.id).map((product) => (
                            <ProductCard key={product.id} product={product} />
                        ))}
                    </div>
                )}
            </section>
        </main>
    );
};

export default ProductList;
