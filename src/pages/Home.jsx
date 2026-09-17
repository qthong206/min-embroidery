import { apiError } from "../services/apiError";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import ProductCard from "../components/ProductCard";

const Home = () => {
    const navigate = useNavigate();
    const [categories, setCategories] = useState([]);
    const [featuredProducts, setFeaturedProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [keyword, setKeyword] = useState("");

    useEffect(() => {
        Promise.all([api.get("/categories"), api.get("/products")])
            .then(([catRes, prodRes]) => {
                setCategories(catRes.data || []);
                const products = prodRes.data || [];
                const newOnes = products.filter((p) => p.isNew);
                const featured = (newOnes.length >= 8 ? newOnes : products).slice(0, 8);
                setFeaturedProducts(featured);
            })
            .catch((err) => console.error("Lỗi tải dữ liệu trang chủ:", apiError(err).code))
            .finally(() => setLoading(false));
    }, []);

    const handleSearch = (e) => {
        e.preventDefault();
        navigate(`/products${keyword.trim() ? `?keyword=${encodeURIComponent(keyword.trim())}` : ""}`);
    };

    return (
        <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[100rem] w-full mx-auto flex flex-col gap-16 animate-fadeIn">

            {/* HERO */}
            <section className="w-full min-h-[60vh] rounded-t-[8rem] rounded-b-[3rem] sm:rounded-t-[10rem] sm:rounded-b-[4rem] relative p-6 sm:p-10 bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
                shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85)] flex flex-col items-center justify-center text-center gap-6">

                <span className="text-xs font-bold text-[#A39B8F] uppercase tracking-[0.3em]">MIN EMBROIDERY</span>
                <h1 className="font-serif text-3xl sm:text-5xl text-[#332E29] leading-snug max-w-2xl">
                    Tranh thêu & quà tặng thủ công, <br className="hidden sm:block" /> gửi trọn tâm ý qua từng đường kim
                </h1>
                <p className="text-sm sm:text-base text-[#7A7369] max-w-xl">
                    Khám phá bộ sưu tập tranh thêu, khung ảnh, đồng hồ, thiệp và phụ kiện quà tặng được chọn lọc thủ công.
                </p>

                <form onSubmit={handleSearch} className="w-full max-w-md flex gap-2 mt-2">
                    <input
                        type="text"
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                        placeholder="Tìm sản phẩm..."
                        className="flex-1 py-3 px-5 text-sm rounded-full bg-[#FDFCFB] text-[#332E29] placeholder-[#A39B8F] shadow-[inset_4px_4px_10px_rgba(0,0,0,0.06),inset_-4px_-4px_10px_rgba(255,255,255,0.8)] focus:outline-none"
                    />
                    <button
                        type="submit"
                        className="px-6 py-3 text-sm font-bold text-white bg-[#849CA9] rounded-full hover:bg-[#71889] transition-colors"
                    >
                        Tìm
                    </button>
                </form>

                <button
                    onClick={() => navigate("/products")}
                    className="mt-2 text-sm font-semibold text-[#849CA9] underline underline-offset-4 hover:text-[#332E29] transition-colors"
                >
                    Xem toàn bộ sản phẩm →
                </button>
            </section>

            {/* DANH MỤC */}
            <section className="flex flex-col gap-6">
                <div className="flex justify-between items-end border-b border-[#DED9D0]/50 pb-3">
                    <h2 className="text-2xl font-serif text-[#332E29]">Danh mục sản phẩm</h2>
                </div>

                {loading ? (
                    <div className="h-24 flex items-center justify-center text-[#A39B8F] italic">Đang tải danh mục...</div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                        {categories.map((cat) => (
                            <button
                                key={cat.id}
                                onClick={() => navigate(`/products?category=${encodeURIComponent(cat.name)}`)}
                                className="relative flex flex-col items-center justify-center gap-2 py-8 px-4 rounded-3xl bg-[#F3EFEB] shadow-[6px_6px_16px_rgba(135,125,110,0.12),_-6px_-6px_16px_rgba(255,255,255,0.8)] hover:-translate-y-1 transition-transform"
                            >
                                {cat.isNew && (
                                    <span className="absolute top-3 right-3 text-[8px] font-bold uppercase bg-[#D48A7A] text-white px-1.5 py-0.5 rounded">NEW</span>
                                )}
                                <span className="text-sm font-semibold text-[#332E29] text-center">{cat.name}</span>
                            </button>
                        ))}
                    </div>
                )}
            </section>

            {/* SẢN PHẨM NỔI BẬT */}
            <section className="flex flex-col gap-6">
                <div className="flex justify-between items-end border-b border-[#DED9D0]/50 pb-3">
                    <h2 className="text-2xl font-serif text-[#332E29]">Sản phẩm nổi bật</h2>
                    <button
                        onClick={() => navigate("/products")}
                        className="text-sm font-semibold text-[#849CA9] hover:text-[#332E29] transition-colors"
                    >
                        Xem tất cả
                    </button>
                </div>

                {loading ? (
                    <div className="h-64 flex items-center justify-center text-[#A39B8F] italic">Đang tải sản phẩm...</div>
                ) : featuredProducts.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-[#A39B8F] italic">Chưa có sản phẩm nào.</div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5 xl:gap-7">
                        {featuredProducts
                            .filter((p) => p && p.id && p.mainImage !== undefined)
                            .map((p) => (
                                <ProductCard key={p.id} product={p} />
                            ))}
                    </div>
                )}
            </section>
        </div>
    );
};

export default Home;