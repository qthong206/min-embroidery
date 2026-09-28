import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiError } from "../services/apiError";
import api from "../services/api";
import ProductCard from "../components/ProductCard";
import { useAuth } from "../contexts/AuthContext";
import { recommendationApi } from "../services/recommendationApi";

const Home = () => {
    const navigate = useNavigate();
    const { status: authStatus, user } = useAuth();
    const [categories, setCategories] = useState([]);
    const [featuredProducts, setFeaturedProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [failedHeroImage, setFailedHeroImage] = useState(null);
    const [recommendationRetry, setRecommendationRetry] = useState(0);
    const [recommendationResult, setRecommendationResult] = useState({ key: null, products: [], error: false });
    const recommendationKey = `${authStatus}:${user?.id ?? "guest"}:${recommendationRetry}`;
    const recommendationLoading = recommendationResult.key !== recommendationKey;
    const recommendationError = !recommendationLoading && recommendationResult.error;
    const recommendations = recommendationLoading ? [] : recommendationResult.products;

    useEffect(() => {
        Promise.all([api.get("/categories"), api.get("/products")])
            .then(([catRes, prodRes]) => {
                setCategories(catRes.data || []);
                const products = prodRes.data || [];
                const newOnes = products.filter((product) => product.isNew);
                setFeaturedProducts((newOnes.length >= 8 ? newOnes : products).slice(0, 8));
            })
            .catch((error) => console.error("Lỗi tải dữ liệu trang chủ:", apiError(error).code))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        if (authStatus === "initializing") return;
        const controller = new AbortController();
        recommendationApi.home({ limit: 20, signal: controller.signal })
            .then((products) => { if (!controller.signal.aborted) setRecommendationResult({ key: recommendationKey, products, error: false }); })
            .catch(() => { if (!controller.signal.aborted) setRecommendationResult({ key: recommendationKey, products: [], error: true }); });
        return () => controller.abort();
    }, [authStatus, user?.id, recommendationKey]);

    const heroProduct = featuredProducts.find((product) => product?.mainImage) || featuredProducts[0];
    const featuredIds = new Set(featuredProducts.map((product) => product.id));
    const uniqueRecommendations = recommendations.filter((product) => product?.id && !featuredIds.has(product.id)).slice(0, 4);

    return (
        <main className="catalogue-page craft-paper mx-auto flex w-full max-w-[96rem] flex-col gap-20 px-4 pb-24 pt-28 sm:px-6 lg:gap-28 lg:px-10">
            <section className="relative overflow-hidden rounded-t-[7rem] rounded-b-[2rem] border border-[#D5C9B9]/65 bg-[#F3EFEB] sm:rounded-t-[9rem] lg:min-h-[39rem]" aria-labelledby="home-hero-title">
                <div className="grid min-h-[inherit] items-stretch lg:grid-cols-[1.08fr_0.92fr]">
                    <div className="flex flex-col justify-center px-7 pb-12 pt-24 text-center sm:px-12 sm:pt-28 lg:px-16 lg:py-24 lg:text-left xl:px-20">
                        <h1 id="home-hero-title" className="max-w-3xl font-serif text-[clamp(2.5rem,5.2vw,5.15rem)] font-semibold leading-[1.04] tracking-[-0.025em] text-[#332E29] [text-wrap:balance]">
                            Tranh thêu & quà tặng thủ công, gửi trọn tâm ý qua từng <span className="whitespace-nowrap">đường kim</span>
                        </h1>
                        <p className="mx-auto mt-7 max-w-xl text-base leading-7 text-[#7A7369] lg:mx-0 lg:text-lg">
                            Khám phá bộ sưu tập tranh thêu, khung ảnh, đồng hồ, thiệp và phụ kiện quà tặng được chọn lọc thủ công.
                        </p>
                        <div className="mt-9 flex flex-col items-center gap-4 sm:flex-row sm:justify-center lg:justify-start">
                            <button
                                type="button"
                                onClick={() => navigate("/products")}
                                className="min-h-12 w-full rounded-full bg-[#849CA9] px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-[#70A1B7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] focus-visible:ring-offset-4 sm:w-auto"
                            >
                                Khám phá bộ sưu tập
                            </button>
                            <a href="#featured-products" className="flex min-h-12 w-full items-center justify-center rounded-full border border-[#6F5847]/55 bg-[#F8F3EC] px-7 py-3 text-sm font-semibold text-[#6F5847] shadow-[0_5px_14px_rgba(111,88,71,0.08)] transition-[background-color,border-color,color,transform] hover:-translate-y-0.5 hover:border-[#6F5847] hover:bg-[#E9DDD0] hover:text-[#4F3E32] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6F5847] focus-visible:ring-offset-4 sm:w-auto">
                                Xem sản phẩm nổi bật
                            </a>
                        </div>
                    </div>

                    <div className="flex min-h-[28rem] items-center justify-center overflow-hidden border-t border-[#D5C9B9]/55 bg-[#E2DACF] p-7 sm:p-10 lg:min-h-full lg:border-l lg:border-t-0 lg:p-12">
                        <div className="arch-stage arch-stage--hero h-[25rem] w-full max-w-[32rem] sm:h-[31rem] lg:h-[33rem]">
                            {heroProduct?.mainImage && failedHeroImage !== heroProduct.mainImage ? (
                                <button
                                    type="button"
                                    onClick={() => navigate(`/product/${heroProduct.id}`, { state: { product: heroProduct } })}
                                    className="arch-frame group relative h-full w-full bg-[#ECE8E1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] focus-visible:ring-offset-4 focus-visible:ring-offset-[#E2DACF]"
                                    aria-label={`Xem ${heroProduct.name}`}
                                >
                                    <img src={heroProduct.mainImage} alt={heroProduct.name} onError={() => setFailedHeroImage(heroProduct.mainImage)} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.025]" />
                                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#332E29]/75 via-[#332E29]/25 to-transparent px-7 pb-7 pt-24 text-left text-white">
                                        <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-white/75">Tác phẩm nổi bật</span>
                                        <span className="mt-2 block font-serif text-2xl sm:text-3xl">{heroProduct.name}</span>
                                    </span>
                                </button>
                            ) : (
                                <div className="arch-frame soft-inset flex h-full w-full flex-col items-center justify-center bg-[#ECE8E1] text-center">
                                    <span className="font-serif text-xl tracking-[0.14em] text-[#7A7369]">MIN EMBROIDERY</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            <section aria-labelledby="category-title">
                <div className="mb-9 flex flex-col gap-3 border-b border-[#D5C9B9]/65 pb-6 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <span className="text-xs font-bold uppercase tracking-[0.25em] text-[#849CA9]">Bộ sưu tập</span>
                        <h2 id="category-title" className="mt-3 font-serif text-3xl text-[#332E29] sm:text-4xl">Chọn theo cảm hứng</h2>
                    </div>
                    <p className="max-w-md text-sm leading-6 text-[#7A7369] sm:text-right">Những nhóm sản phẩm đang có tại MIN EMBROIDERY.</p>
                </div>

                {loading ? (
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                        {[0, 1, 2].map((item) => <div key={item} className="h-44 animate-pulse rounded-3xl bg-[#E2DACF]/60" />)}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:gap-6">
                        {categories.map((category, index) => {
                            return (
                                <button
                                    type="button"
                                    key={category.id}
                                    onClick={() => navigate(`/products?category=${encodeURIComponent(category.name)}`)}
                                    className="group relative min-h-44 overflow-hidden rounded-3xl border border-[#D5C9B9]/65 bg-[#F3EFEB] p-5 text-left transition-[transform,border-color] duration-200 hover:-translate-y-1 hover:border-[#849CA9]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] sm:min-h-56 sm:p-7"
                                >
                                    <span className="absolute -right-10 -top-12 h-36 w-36 rounded-full border border-[#849CA9]/15 transition-transform duration-300 group-hover:scale-110 sm:h-44 sm:w-44" aria-hidden="true" />
                                    <span className="absolute inset-0 bg-gradient-to-t from-[#F3EFEB] via-[#F3EFEB]/65 to-transparent" aria-hidden="true" />
                                    <span className="relative flex h-full flex-col justify-between gap-8">
                                        <span className="text-xs font-semibold tracking-[0.18em] text-[#849CA9]">0{index + 1}</span>
                                        <span>
                                            <span className="block font-serif text-xl text-[#332E29] sm:text-2xl">{category.name}</span>
                                            <span className="mt-2 block text-sm text-[#7A7369]">Khám phá bộ sưu tập →</span>
                                        </span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </section>

            <section id="featured-products" aria-labelledby="featured-title" className="scroll-mt-28">
                <div className="mb-9 flex items-end justify-between gap-6 border-b border-[#D5C9B9]/65 pb-6">
                    <div>
                        <span className="text-xs font-bold uppercase tracking-[0.25em] text-[#849CA9]">Tuyển chọn</span>
                        <h2 id="featured-title" className="mt-3 font-serif text-3xl text-[#332E29] sm:text-4xl">Sản phẩm nổi bật</h2>
                        <p className="mt-3 max-w-xl text-sm leading-6 text-[#7A7369]">Những sản phẩm mới và nổi bật trong bộ sưu tập hiện tại.</p>
                    </div>
                    <button type="button" onClick={() => navigate("/products")} className="hidden flex-shrink-0 text-sm font-semibold text-[#849CA9] underline underline-offset-8 hover:text-[#332E29] sm:block">
                        Xem tất cả sản phẩm
                    </button>
                </div>

                {loading ? (
                    <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
                        {[0, 1, 2, 3].map((item) => <div key={item} className="aspect-[4/6] animate-pulse rounded-t-[3.5rem] rounded-b-2xl bg-[#E2DACF]/60" />)}
                    </div>
                ) : featuredProducts.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-[#D5C9B9] px-6 py-20 text-center text-base text-[#7A7369]">Chưa có sản phẩm nào.</div>
                ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:gap-8">
                        {featuredProducts.filter((product) => product?.id).map((product) => (
                            <ProductCard key={product.id} product={product} />
                        ))}
                    </div>
                )}

                <button type="button" onClick={() => navigate("/products")} className="mt-8 w-full rounded-full border border-[#849CA9]/55 px-6 py-3 text-sm font-semibold text-[#849CA9] sm:hidden">
                    Xem tất cả sản phẩm
                </button>
            </section>

            <section aria-labelledby="recommendations-title">
                <div className="mb-9 border-b border-[#D5C9B9]/65 pb-6">
                    <span className="text-xs font-bold uppercase tracking-[0.25em] text-[#849CA9]">Gợi ý từ bộ sưu tập</span>
                    <h2 id="recommendations-title" className="mt-3 font-serif text-3xl text-[#332E29] sm:text-4xl">Dành cho bạn</h2>
                    <p className="mt-3 text-sm leading-6 text-[#7A7369]">Khám phá thêm những sản phẩm có thể hợp với bạn.</p>
                </div>
                {recommendationLoading ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-label="Đang tải gợi ý">
                        {[0, 1, 2, 3].map((item) => <div key={item} className="aspect-[4/6] animate-pulse rounded-t-[3.5rem] rounded-b-2xl bg-[#E2DACF]/60" />)}
                    </div>
                ) : recommendationError ? (
                    <div className="rounded-3xl border border-[#D5C9B9] px-6 py-10 text-center text-sm text-[#7A7369]">
                        Chưa thể tải gợi ý lúc này.
                        <button type="button" onClick={() => setRecommendationRetry((value) => value + 1)} className="ml-3 font-semibold text-[#849CA9] underline underline-offset-4">Thử lại</button>
                    </div>
                ) : uniqueRecommendations.length === 0 ? (
                    <p className="rounded-3xl border border-dashed border-[#D5C9B9] px-6 py-10 text-center text-sm text-[#7A7369]">Chưa có thêm sản phẩm phù hợp để gợi ý.</p>
                ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:gap-8">
                        {uniqueRecommendations.map((product) => <ProductCard key={product.id} product={product} />)}
                    </div>
                )}
            </section>
        </main>
    );
};

export default Home;
