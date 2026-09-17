import { useNavigate } from "react-router-dom";

export default function ProductCard({ product }) {
    const navigate = useNavigate();

    // 1. Kiểm tra an toàn: Nếu không có object product, trả về null để không sập giao diện
    if (!product) return null;

    // 2. Đồng bộ thuộc tính enableDiscount khớp với Entity Product.java của Backend
    const hasDiscount = product.enableDiscount && product.discountPercent > 0;
    const displayPrice = hasDiscount ? product.price * (1 - product.discountPercent / 100) : product.price;

    // Các kiểu khung hình vòm đặc trưng nghệ thuật (Niche Shapes)
    const nicheShapes = [
        {
            outer: "rounded-t-[8rem] rounded-b-[2rem]",
            inner: "rounded-t-[6.75rem] rounded-b-[0.75rem]"
        },
        {
            outer: "rounded-[3rem]",
            inner: "rounded-[1.75rem]"
        },
        {
            outer: "rounded-t-[3rem] rounded-b-[5rem]",
            inner: "rounded-t-[1.75rem] rounded-b-[3.75rem]"
        },
        {
            outer: "rounded-tl-[6rem] rounded-br-[6rem] rounded-tr-[2rem] rounded-bl-[2rem]",
            inner: "rounded-tl-[4.75rem] rounded-br-[4.75rem] rounded-tr-[0.75rem] rounded-bl-[0.75rem]"
        }
    ];

    const shape = nicheShapes[product.id % nicheShapes.length] || nicheShapes[0];

    // 🔥 Đã sửa: dùng đúng field phẳng categoryName từ Backend, không còn object category
    const categoryName = product.categoryName || "Tác phẩm";

    return (
        <div
            onClick={() => navigate(`/product/${product.id}`, { state: { product } })}
            className="group flex flex-col items-center justify-between cursor-pointer w-full"
        >
            {/* KHUNG ẢNH NGHỆ THUẬT */}
            <div className={`w-full aspect-[4/5] bg-[#DED9D0]/30 ${shape.outer} p-3 shadow-[8px_8px_20px_rgba(135,125,110,0.08),_-6px_-6px_15px_rgba(255,255,255,0.7)] transition-all duration-500 group-hover:shadow-[12px_12px_25px_rgba(135,125,110,0.15)] flex items-center justify-center relative overflow-hidden`}>
                <div className={`w-full h-full ${shape.inner} overflow-hidden bg-[#EAE5DC] shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05)] relative`}>

                    {/* Ảnh dự phòng (Fallback Image) đề phòng dữ liệu từ DB bị null không gây sập */}
                    <img
                        src={product?.mainImage || "https://placehold.co/400x500?text=MIN+EMBROIDERY"}
                        alt={product?.name || "Product"}
                        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                        onError={(e) => {
                            // Nếu link ảnh die hoặc lỗi, tự động đắp ảnh mặc định sạch sẽ vào
                            e.target.src = "https://placehold.co/400x500?text=MIN+EMBROIDERY";
                        }}
                    />

                    <div className="absolute inset-0 bg-gradient-to-t from-black/5 to-transparent opacity-60"></div>
                </div>
            </div>

            {/* BLOCK THÔNG TIN TÁC PHẨM */}
            <div className="relative z-20 w-[95%] bg-[#FDFCFB] rounded-2xl p-4 mt-[-2rem] shadow-[0_10px_20px_rgba(0,0,0,0.06),inset_1px_1px_1px_white,inset_-1px_-1px_1px_rgba(0,0,0,0.01)] border border-white flex flex-col items-center text-center transition-transform duration-500 group-hover:-translate-y-3 group-hover:shadow-[0_15px_30px_rgba(0,0,0,0.12)]">

                {/* BADGES */}
                <div className="flex justify-center gap-1.5 mb-2 h-4">
                    {product.isNew && (
                        <span className="bg-[#849CA9] text-white text-[8px] font-bold px-2 py-0.5 rounded-sm tracking-widest uppercase">
                            Mới
                        </span>
                    )}
                    {hasDiscount && (
                        <span className="bg-[#D48A7A] text-white text-[8px] font-bold px-2 py-0.5 rounded-sm">
                            -{product.discountPercent}%
                        </span>
                    )}
                </div>

                {/* CATEGORY */}
                <span className="text-[10px] text-[#A39B8F] uppercase tracking-[0.15em] font-medium mb-1.5">
                    {categoryName}
                </span>

                {/* NAME */}
                <h3 className="font-serif text-[14px] text-[#332E29] mb-3 line-clamp-2 px-2 h-10 flex items-center justify-center font-semibold leading-relaxed group-hover:text-[#849CA9] transition-colors">
                    {product?.name || "Tác phẩm nghệ thuật"}
                </h3>

                {/* PRICE */}
                <div className="flex items-center gap-2.5">
                    {hasDiscount && (
                        <span className="text-[11px] text-[#A39B8F] line-through font-mono">
                            {product.price?.toLocaleString('vi-VN')}đ
                        </span>
                    )}
                    <span className="text-[13px] font-bold font-mono text-[#7A7369]">
                        {displayPrice?.toLocaleString('vi-VN')}đ
                    </span>
                </div>
            </div>
        </div>
    );
}