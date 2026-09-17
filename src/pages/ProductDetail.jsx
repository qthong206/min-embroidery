import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { apiError } from "../services/apiError";
import api from "../services/api";
import { useCart } from "../contexts/CartContext";
import { useAuth } from "../contexts/AuthContext";

const ProductDetail = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { addToCart } = useCart();
    const { status } = useAuth();
    const location = useLocation();

    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [quantity, setQuantity] = useState(1);
    const [activeImage, setActiveImage] = useState(null);
    const [adding, setAdding] = useState(false);
    const [message, setMessage] = useState(null);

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

    if (loading) {
        return (
            <div className="pt-28 h-64 flex items-center justify-center text-[#A39B8F] italic">
                Đang tải sản phẩm...
            </div>
        );
    }

    if (!product) {
        return (
            <div className="pt-28 h-64 flex items-center justify-center text-[#A39B8F] italic">
                Không tìm thấy sản phẩm.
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
        <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[80rem] w-full mx-auto flex flex-col gap-16 animate-fadeIn">
            <div className="flex flex-col lg:flex-row gap-10">
                {/* HÌNH ẢNH */}
                <div className="w-full lg:w-1/2 flex flex-col gap-4">
                    <div className="w-full aspect-[4/5] rounded-3xl overflow-hidden bg-[#EAE5DC] shadow-[8px_8px_20px_rgba(135,125,110,0.1)]">
                        <img
                            src={activeImage}
                            alt={product.name}
                            className="w-full h-full object-cover"
                            onError={(e) => { e.target.src = "https://placehold.co/500x625?text=MIN+EMBROIDERY"; }}
                        />
                    </div>
                    {allImages.length > 1 && (
                        <div className="flex gap-3 overflow-x-auto pb-1">
                            {allImages.map((img, idx) => (
                                <button
                                    key={idx}
                                    onClick={() => setActiveImage(img)}
                                    className={`w-16 h-16 flex-shrink-0 rounded-xl overflow-hidden border-2 ${activeImage === img ? "border-[#849CA9]" : "border-transparent"}`}
                                >
                                    <img src={img} alt="" className="w-full h-full object-cover" />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* THÔNG TIN */}
                <div className="w-full lg:w-1/2 flex flex-col gap-5">
                    <div className="flex gap-2">
                        {product.isNew && (
                            <span className="bg-[#849CA9] text-white text-[10px] font-bold px-2.5 py-1 rounded-sm uppercase tracking-widest">Mới</span>
                        )}
                        {hasDiscount && (
                            <span className="bg-[#D48A7A] text-white text-[10px] font-bold px-2.5 py-1 rounded-sm">-{product.discountPercent}%</span>
                        )}
                    </div>

                    <span className="text-xs text-[#A39B8F] uppercase tracking-[0.2em] font-medium">
                        {product.categoryName}
                    </span>

                    <h1 className="font-serif text-2xl sm:text-3xl text-[#332E29] leading-snug">
                        {product.name}
                    </h1>

                    <div className="flex items-center gap-3">
                        {hasDiscount && (
                            <span className="text-sm text-[#A39B8F] line-through font-mono">
                                {product.price.toLocaleString("vi-VN")}đ
                            </span>
                        )}
                        <span className="text-2xl font-bold font-mono text-[#7A7369]">
                            {displayPrice.toLocaleString("vi-VN")}đ
                        </span>
                    </div>

                    <p className="text-sm text-[#7A7369] leading-relaxed">
                        {product.description}
                    </p>

                    <div className="grid grid-cols-2 gap-3 text-sm text-[#332E29] py-4 border-y border-[#DED9D0]/50">
                        <div>
                            <span className="text-[#A39B8F] block text-xs uppercase tracking-wide mb-1">Kích thước</span>
                            {product.sizeOptionName || product.size}
                        </div>
                        <div>
                            <span className="text-[#A39B8F] block text-xs uppercase tracking-wide mb-1">Thời gian hoàn thành</span>
                            {product.completionTime || "Đang cập nhật"}
                        </div>
                        <div>
                            <span className="text-[#A39B8F] block text-xs uppercase tracking-wide mb-1">Tồn kho</span>
                            {outOfStock ? "Hết hàng" : `Còn ${product.stock} sản phẩm`}
                        </div>
                    </div>

                    {/* CHỌN SỐ LƯỢNG + THÊM GIỎ HÀNG */}
                    <div className="flex items-center gap-4 mt-2">
                        <div className="flex items-center border border-[#DED9D0] rounded-full overflow-hidden">
                            <button
                                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                className="w-10 h-10 flex items-center justify-center text-[#7A7369] hover:bg-[#F3EFEB]"
                            >
                                −
                            </button>
                            <span className="w-10 text-center text-sm font-semibold">{quantity}</span>
                            <button
                                onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                                className="w-10 h-10 flex items-center justify-center text-[#7A7369] hover:bg-[#F3EFEB]"
                            >
                                +
                            </button>
                        </div>

                        <button
                            onClick={handleAddToCart}
                            disabled={outOfStock || adding || status === "initializing" || status === "error"}
                            className="flex-1 py-3 rounded-full text-sm font-bold text-white bg-[#849CA9] hover:bg-[#71889] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {outOfStock ? "Hết hàng" : adding ? "Đang thêm..." : "Thêm vào giỏ hàng"}
                        </button>
                    </div>

                    {message && (
                        <p className={`text-sm ${message.type === "success" ? "text-[#849CA9]" : "text-[#D48A7A]"}`}>
                            {message.text}
                        </p>
                    )}
                </div>
            </div>

            {/* ĐÁNH GIÁ — TODO: chờ ReviewController */}
            <div className="flex flex-col gap-4 border-t border-[#DED9D0]/50 pt-10">
                <h2 className="text-xl font-serif text-[#332E29]">Đánh giá sản phẩm</h2>
                <div className="h-32 flex items-center justify-center text-[#A39B8F] italic text-sm bg-[#F3EFEB]/50 rounded-2xl">
                    Tính năng đánh giá đang được phát triển.
                </div>
            </div>
        </div>
    );
};

export default ProductDetail;