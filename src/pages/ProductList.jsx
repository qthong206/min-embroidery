import ProductCard from "../components/ProductCard";
import { useProductFilter } from "../hooks/useProductFilter";

const ProductList = () => {
    const {
        categories,
        selectedCategory, setSelectedCategory,
        keyword, setKeyword,
        loading, filteredProducts,
    } = useProductFilter();

    return (
        <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[100rem] w-full mx-auto flex flex-col lg:flex-row gap-10 animate-fadeIn">
            <aside className="w-full lg:w-64 flex-shrink-0 flex flex-col gap-8">
                <div className="flex flex-col gap-3">
                    <span className="text-xs font-bold text-[#A39B8F] uppercase tracking-[0.2em]">Tìm kiếm</span>
                    <input
                        type="text"
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                        placeholder="Tìm sản phẩm..."
                        className="w-full py-3 px-4 text-sm rounded-2xl bg-[#F3EFEB] text-[#332E29] placeholder-[#A39B8F] shadow-[inset_4px_4px_10px_rgba(0,0,0,0.06),inset_-4px_-4px_10px_rgba(255,255,255,0.8)] focus:outline-none"
                    />
                </div>

                <div className="flex flex-col gap-3">
                    <span className="text-xs font-bold text-[#A39B8F] uppercase tracking-[0.2em]">Danh mục</span>
                    <div className="flex flex-col gap-1.5">
                        <button
                            onClick={() => setSelectedCategory("Tất cả")}
                            className={`text-left px-4 py-2.5 text-sm rounded-xl transition-all ${selectedCategory === "Tất cả" ? "font-bold text-white bg-[#849CA9]" : "text-[#7A7369] hover:bg-[#DED9D0]/40"}`}
                        >
                            Tất cả sản phẩm
                        </button>
                        {categories.map((cat) => (
                            <button
                                key={cat.id}
                                onClick={() => setSelectedCategory(cat.name)}
                                className={`text-left px-4 py-2.5 text-sm rounded-xl flex justify-between items-center transition-all ${selectedCategory === cat.name ? "font-bold text-white bg-[#849CA9]" : "text-[#7A7369] hover:bg-[#DED9D0]/40"}`}
                            >
                                <span>{cat.name}</span>
                                {cat.isNew && (
                                    <span className="text-[8px] font-bold uppercase bg-[#D48A7A] text-white px-1.5 py-0.5 rounded scale-90">NEW</span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            </aside>

            <main className="flex-1 flex flex-col gap-6">
                <div className="flex justify-between items-end border-b border-[#DED9D0]/50 pb-4">
                    <h1 className="text-2xl font-serif text-[#332E29]">
                        {selectedCategory}
                        {keyword && (
                            <span className="text-base text-[#849CA9] ml-2 font-sans font-normal">
                                — "{keyword}"
                            </span>
                        )}
                    </h1>
                    <span className="text-sm text-[#A39B8F] font-mono">{filteredProducts.length} sản phẩm</span>
                </div>

                {loading ? (
                    <div className="h-64 flex flex-col items-center justify-center text-[#7A7369] gap-2 font-serif italic">
                        <div className="w-8 h-8 border-2 border-[#849CA9] border-t-transparent rounded-full animate-spin"></div>
                        <p>Đang tải sản phẩm...</p>
                    </div>
                ) : filteredProducts.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-[#A39B8F] font-serif italic">
                        Không tìm thấy sản phẩm phù hợp.
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 xl:gap-7">
                        {filteredProducts
                            .filter((p) => p && p.id && p.mainImage !== undefined)
                            .map((p) => (
                                <ProductCard key={p.id} product={p} />
                            ))}
                    </div>
                )}
            </main>
        </div>
    );
};

export default ProductList;