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
        <div className="pt-28 pb-8 px-3 sm:px-6 lg:px-8 max-w-[120rem] w-full mx-auto flex-1 flex flex-col animate-fadeIn">
            {/* Outer arched vault frame — claymorphic shell */}
            <div className="w-full flex-1 min-h-[680px] rounded-t-[8rem] rounded-b-[3rem] sm:rounded-t-[12rem] sm:rounded-b-[4rem] relative p-[14px] sm:p-[22px] lg:p-[28px] bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
                shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)] flex flex-col">

                {/* Gloss overlay */}
                <div className="absolute inset-0 bg-gradient-to-tr from-[#DED9D0]/30 via-transparent to-white/40 pointer-events-none" style={{ borderRadius: 'inherit' }} />

                {/* Inner alcove */}
                <div className="w-full flex-1 bg-[#ECE8E1] rounded-t-[7rem] rounded-b-[2.5rem] sm:rounded-t-[10.5rem] sm:rounded-b-[3.5rem] relative flex flex-col overflow-hidden
                    shadow-[inset_25px_25px_45px_rgba(125,115,100,0.40),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">

                    <div className="flex flex-col lg:flex-row gap-8 xl:gap-12 px-6 sm:px-10 xl:px-14 pt-14 sm:pt-20 pb-10 h-full relative z-10">

                        {/* ── SIDEBAR ── */}
                        <aside className="w-full lg:w-[17rem] flex-shrink-0 flex flex-col gap-8 lg:h-full lg:overflow-y-auto hide-scroll pb-6">

                            {/* Search */}
                            <div className="flex flex-col gap-3">
                                <span className="text-xs font-bold text-[#A39B8F] uppercase tracking-[0.2em]">Tìm kiếm</span>
                                <div className="relative">
                                    <input
                                        type="search"
                                        value={keyword}
                                        onChange={(e) => setKeyword(e.target.value)}
                                        maxLength={100}
                                        placeholder="Tìm sản phẩm..."
                                        className="w-full py-3 pl-4 pr-10 text-sm rounded-2xl bg-[#F3EFEB] text-[#332E29] placeholder-[#A39B8F] shadow-[inset_4px_4px_10px_rgba(0,0,0,0.06),inset_-4px_-4px_10px_rgba(255,255,255,0.8)] focus:outline-none transition-shadow focus:shadow-[inset_5px_5px_12px_rgba(0,0,0,0.08),inset_-4px_-4px_10px_rgba(255,255,255,0.8)]"
                                    />
                                    {keyword && (
                                        <button type="button" onClick={() => setKeyword("")} aria-label="Xóa từ khóa" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A39B8F] hover:text-[#332E29]">×</button>
                                    )}
                                </div>
                            </div>

                            {/* Category list */}
                            <div className="flex flex-col gap-3">
                                <span className="text-xs font-bold text-[#A39B8F] uppercase tracking-[0.2em]">Bộ sưu tập</span>
                                {/* Vertical accent line + items */}
                                <div className="flex flex-col gap-1 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-px before:bg-gradient-to-b before:from-[#DED9D0] before:to-transparent">
                                    <button
                                        onClick={() => setSelectedCategory("Tất cả")}
                                        className={`text-left pl-8 py-2.5 text-sm transition-all duration-200 ${selectedCategory === "Tất cả" ? "font-bold text-[#849CA9]" : "text-[#7A7369] hover:text-[#332E29]"}`}
                                    >
                                        Tất cả sản phẩm
                                    </button>
                                    {categories.map((cat) => (
                                        <button
                                            key={cat.id}
                                            onClick={() => setSelectedCategory(cat.name)}
                                            className={`text-left pl-8 py-2.5 text-sm w-full pr-4 flex justify-between items-center transition-all duration-200 ${selectedCategory === cat.name ? "font-bold text-[#849CA9]" : "text-[#7A7369] hover:text-[#332E29]"}`}
                                        >
                                            <span>{cat.name}</span>
                                            {cat.isNew && (
                                                <span className="text-[8px] font-bold uppercase bg-[#D48A7A] text-white px-1.5 py-0.5 rounded scale-90 animate-pulse">NEW</span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </aside>

                        {/* ── MAIN ── */}
                        <main className="flex-1 flex flex-col lg:h-full lg:overflow-hidden pr-1 sm:pr-4">

                            {/* Heading bar */}
                            <div className="flex justify-between items-end border-b border-[#DED9D0]/50 pb-4 mb-6 flex-shrink-0">
                                <h1 className="text-2xl font-serif text-[#332E29] tracking-wide">
                                    {selectedCategory}
                                    {keyword && (
                                        <span className="text-base text-[#849CA9] ml-2 font-sans font-normal">
                                            — "{keyword}"
                                        </span>
                                    )}
                                </h1>
                                <span className="text-sm text-[#A39B8F] font-mono">{filteredProducts.length} sản phẩm</span>
                            </div>

                            {/* Scrollable product area */}
                            <div className="flex-1 lg:overflow-y-auto hide-scroll pb-16 scroll-smooth">
                                {loading ? (
                                    <div className="h-64 flex flex-col items-center justify-center text-[#7A7369] gap-2 font-serif italic">
                                        <div className="w-8 h-8 border-2 border-[#849CA9] border-t-transparent rounded-full animate-spin" />
                                        <p>Đang tải sản phẩm...</p>
                                    </div>
                                ) : error ? (
                                    <div className="h-64 flex flex-col items-center justify-center gap-3 text-center">
                                        <p className="text-[#D48A7A] text-sm">{error}</p>
                                        <button type="button" onClick={retry} className="px-4 py-2 rounded-xl bg-[#849CA9] text-white text-xs font-semibold">Thử lại</button>
                                    </div>
                                ) : filteredProducts.length === 0 ? (
                                    <div className="h-64 flex items-center justify-center text-[#A39B8F] font-serif italic">
                                        Không tìm thấy sản phẩm phù hợp.
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5 xl:gap-7 items-start pt-4">
                                        {filteredProducts
                                            .filter((p) => p && p.id && p.mainImage !== undefined)
                                            .map((p) => (
                                                <ProductCard key={p.id} product={p} />
                                            ))}
                                    </div>
                                )}
                            </div>
                        </main>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProductList;
