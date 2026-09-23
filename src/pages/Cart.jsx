import { apiError } from "../services/apiError";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "../contexts/CartContext";
import { ShoppingCartIcon, TrashIcon } from "../components/CustomerIcon";

const Cart = () => {
    const { cart, error: cartError, updateCartItem, removeCartItem, clearCart } = useCart();
    const navigate = useNavigate();
    const [error, setError] = useState(null);
    const [updatingId, setUpdatingId] = useState(null);
    const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
    const [clearing, setClearing] = useState(false);

    const items = cart.items || [];

    const handleQuantityChange = async (item, delta) => {
        const newQty = item.quantity + delta;
        if (newQty < 1) return;
        setUpdatingId(item.id);
        try {
            await updateCartItem(item.id, newQty);
        } catch (err) {
            setError(apiError(err).message);
        } finally {
            setUpdatingId(null);
        }
    };

    const handleRemove = async (item) => {
        setUpdatingId(item.id);
        try {
            await removeCartItem(item.id);
        } catch (err) {
            setError(apiError(err).message);
        } finally {
            setUpdatingId(null);
        }
    };

    const handleClearCart = async () => {
        setClearing(true);
        setError(null);
        try {
            await clearCart();
            setClearConfirmOpen(false);
        } catch (err) {
            setError(apiError(err).message);
        } finally {
            setClearing(false);
        }
    };

    /* ── Cart error ── */
    if (cartError) {
        return (
            <div role="alert" className="pt-28 p-6 text-[#D48A7A] text-sm text-center">
                {cartError.message}
            </div>
        );
    }

    /* ── Empty state ── */
    if (items.length === 0) {
        return (
            <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[60rem] w-full mx-auto flex-1 flex flex-col animate-fadeIn">
                <div className="flex-1 min-h-[60vh] rounded-[3rem] sm:rounded-[4rem] relative p-[14px] sm:p-[22px]
                    bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
                    shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)] flex">
                    <div className="w-full h-full bg-[#ECE8E1] rounded-[2.5rem] sm:rounded-[3.5rem] flex flex-col items-center justify-center gap-6 text-center p-10
                        shadow-[inset_25px_25px_45px_rgba(125,115,100,0.40),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">
                        {/* Decorative niche icon */}
                        <div className="w-24 h-28 rounded-t-[4rem] rounded-b-[1rem] bg-[#E2DACF]
                            shadow-[inset_6px_6px_14px_rgba(125,115,100,0.3),_inset_-3px_-3px_8px_rgba(255,255,255,0.8)]
                            flex items-center justify-center text-[#849CA9]">
                            <ShoppingCartIcon size={34} />
                        </div>
                        <h1 className="text-2xl font-serif text-[#332E29]">Giỏ hàng của bạn đang trống</h1>
                        <p className="text-sm text-[#A39B8F] italic max-w-xs">Hãy khám phá các tác phẩm thêu tay tinh tế của Min Embroidery.</p>
                        <button
                            onClick={() => navigate("/products")}
                            className="px-8 py-3 rounded-2xl text-sm font-bold text-white bg-[#849CA9]
                                shadow-[inset_2px_2px_4px_rgba(255,255,255,0.3),_inset_-2px_-2px_4px_rgba(0,0,0,0.1),_4px_6px_15px_rgba(132,156,169,0.4)]
                                hover:bg-[#708A96] hover:-translate-y-0.5 active:translate-y-0 transition-all uppercase tracking-widest"
                        >
                            Khám phá sản phẩm
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[90rem] w-full mx-auto flex-1 flex flex-col animate-fadeIn">

            {/* ── OUTER VAULT SHELL ── */}
            <div className="flex-1 rounded-[3rem] sm:rounded-[4rem] relative p-[14px] sm:p-[22px]
                bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9]
                shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)] flex flex-col">

                {/* Gloss */}
                <div className="absolute inset-0 bg-gradient-to-tr from-[#DED9D0]/30 via-transparent to-white/40 pointer-events-none" style={{ borderRadius: 'inherit' }} />

                {/* ── INNER ALCOVE ── */}
                <div className="w-full flex-1 bg-[#ECE8E1] rounded-[2.5rem] sm:rounded-[3rem] relative flex flex-col lg:flex-row gap-8 p-6 sm:p-10
                    shadow-[inset_25px_25px_45px_rgba(125,115,100,0.40),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)]">

                    {/* ── LEFT: ITEM LIST ── */}
                    <div className="flex-1 flex flex-col min-w-0">

                        {/* Header */}
                        <div className="flex justify-between items-end border-b border-[#DED9D0]/80 pb-4 mb-6 flex-shrink-0">
                            <h1 className="text-2xl sm:text-3xl font-serif text-[#332E29] tracking-wide">Giỏ hàng</h1>
                            <div className="flex items-center gap-4">
                                <span className="text-sm text-[#A39B8F] font-mono">{items.length} sản phẩm</span>
                                <button
                                    type="button"
                                    onClick={() => setClearConfirmOpen(true)}
                                    className="px-3 py-2 rounded-xl border border-[#D48A7A]/55 text-xs font-semibold text-[#D48A7A]
                                        hover:bg-[#D48A7A]/10 hover:border-[#D48A7A] transition-colors"
                                >
                                    Xóa tất cả
                                </button>
                            </div>
                        </div>

                        {/* Inline error */}
                        {error && (
                            <p role="alert" className="text-sm text-[#D48A7A] mb-4 text-center">{error}</p>
                        )}

                        {clearConfirmOpen && (
                            <div role="alertdialog" aria-labelledby="clear-cart-title"
                                className="mb-5 rounded-2xl border border-[#D48A7A]/35 bg-[#F3EFEB] p-4 shadow-[4px_5px_12px_rgba(135,125,110,0.12)]">
                                <p id="clear-cart-title" className="text-sm font-semibold text-[#332E29]">
                                    Xóa toàn bộ sản phẩm khỏi giỏ hàng?
                                </p>
                                <div className="mt-3 flex justify-end gap-2">
                                    <button type="button" onClick={() => setClearConfirmOpen(false)} disabled={clearing}
                                        className="px-4 py-2 rounded-xl text-xs font-semibold text-[#7A7369] hover:bg-[#DED9D0]/60 disabled:opacity-50">
                                        Hủy
                                    </button>
                                    <button type="button" onClick={handleClearCart} disabled={clearing}
                                        className="px-4 py-2 rounded-xl border border-[#D48A7A] text-xs font-semibold text-[#D48A7A] hover:bg-[#D48A7A]/10 disabled:opacity-50">
                                        {clearing ? "Đang xóa..." : "Xóa tất cả"}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Item cards — scrollable on desktop */}
                        <div className="flex-1 lg:overflow-y-auto hide-scroll space-y-4 pb-4 pr-1">
                            {items.map((item) => (
                                <div
                                    key={item.id}
                                    className={`flex flex-col sm:flex-row items-center gap-5 p-4 rounded-3xl bg-[#F3EFEB] border border-white/40
                                        shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)]
                                        transition-opacity duration-200 ${updatingId === item.id ? "opacity-50" : "opacity-100"}`}
                                >
                                    {/* Image niche */}
                                    <div className="w-24 h-24 sm:w-28 sm:h-28 flex-shrink-0 rounded-2xl bg-[#E9E4DB] p-2
                                        shadow-[inset_5px_5px_10px_rgba(125,115,100,0.3),_inset_-3px_-3px_8px_rgba(255,255,255,0.8)]">
                                        <img
                                            src={item.productImage}
                                            alt={item.productName}
                                            className="w-full h-full object-cover rounded-xl shadow-sm"
                                            onError={(e) => { e.target.src = "https://placehold.co/100x100?text=MIN+EMBROIDERY"; }}
                                        />
                                    </div>

                                    {/* Info */}
                                    <div className="flex-1 flex flex-col justify-center text-center sm:text-left min-w-0">
                                        <h3 className="font-serif text-base sm:text-lg text-[#332E29] mb-1 line-clamp-2">
                                            {item.productName}
                                        </h3>
                                        <p className="text-[#849CA9] font-mono font-bold text-sm">
                                            {item.productPrice.toLocaleString("vi-VN")}đ
                                        </p>
                                        {/* Subtotal on mobile */}
                                        <p className="text-xs text-[#A39B8F] font-mono mt-0.5 sm:hidden">
                                            Tổng: {item.subtotal.toLocaleString("vi-VN")}đ
                                        </p>
                                    </div>

                                    {/* Controls */}
                                    <div className="flex items-center gap-4 flex-shrink-0">
                                        {/* Qty stepper */}
                                        <div className="flex items-center bg-[#EBE7E0] rounded-full p-1
                                            shadow-[inset_3px_3px_6px_rgba(125,115,100,0.2),_inset_-3px_-3px_6px_rgba(255,255,255,0.7)]">
                                            <button
                                                onClick={() => handleQuantityChange(item, -1)}
                                                disabled={updatingId === item.id}
                                                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7A7369] hover:bg-[#DED9D0] transition-colors disabled:opacity-40"
                                            >
                                                −
                                            </button>
                                            <span className="w-8 text-center text-sm font-bold font-mono text-[#332E29]">
                                                {item.quantity}
                                            </span>
                                            <button
                                                onClick={() => handleQuantityChange(item, 1)}
                                                disabled={updatingId === item.id}
                                                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7A7369] hover:bg-[#DED9D0] transition-colors disabled:opacity-40"
                                            >
                                                +
                                            </button>
                                        </div>

                                        {/* Subtotal — desktop only */}
                                        <span className="hidden sm:block w-28 text-right text-sm font-bold font-mono text-[#332E29]">
                                            {item.subtotal.toLocaleString("vi-VN")}đ
                                        </span>

                                        {/* Remove */}
                                        <button
                                            onClick={() => handleRemove(item)}
                                            disabled={updatingId === item.id}
                                            aria-label="Xóa sản phẩm"
                                            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#D48A7A] bg-[#F3EFEB] flex-shrink-0
                                                shadow-[3px_3px_8px_rgba(135,125,110,0.2),_-3px_-3px_8px_rgba(255,255,255,0.8)]
                                                hover:shadow-[inset_3px_3px_6px_rgba(135,125,110,0.2),_inset_-3px_-3px_6px_rgba(255,255,255,0.8)]
                                                transition-all disabled:opacity-40"
                                        >
                                            <TrashIcon size={17} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* ── RIGHT: ORDER SUMMARY ── */}
                    <div className="w-full lg:w-80 flex-shrink-0">
                        <div className="bg-[#EBE7E0] rounded-3xl p-6 sm:p-8 flex flex-col gap-4 h-full
                            shadow-[8px_8px_20px_rgba(135,125,110,0.2),_-5px_-5px_15px_rgba(255,255,255,0.8),_inset_1px_1px_2px_rgba(255,255,255,0.9)]">

                            <h2 className="text-xs font-bold text-[#A39B8F] uppercase tracking-[0.2em]">Tổng quan đơn hàng</h2>

                            <div className="space-y-3 flex-1">
                                <div className="flex justify-between text-sm text-[#7A7369]">
                                    <span>Tạm tính:</span>
                                    <span className="font-mono">{cart.totalAmount.toLocaleString("vi-VN")}đ</span>
                                </div>
                                <div className="flex justify-between text-sm text-[#7A7369]">
                                    <span>Vận chuyển:</span>
                                    <span className="text-[#A39B8F] italic text-xs">Tính ở bước thanh toán</span>
                                </div>

                                {/* Divider */}
                                <div className="w-full h-px bg-gradient-to-r from-transparent via-[#DED9D0] to-transparent my-2" />

                                <div className="flex justify-between items-end">
                                    <span className="text-sm font-bold text-[#332E29]">Tổng cộng:</span>
                                    <span className="text-2xl font-bold font-mono text-[#849CA9]">
                                        {cart.totalAmount.toLocaleString("vi-VN")}đ
                                    </span>
                                </div>
                            </div>

                            {/* Checkout CTA */}
                            <button
                                onClick={() => navigate("/checkout")}
                                className="w-full mt-2 py-4 rounded-2xl bg-[#849CA9] text-white font-bold tracking-widest text-sm uppercase
                                    shadow-[inset_2px_2px_4px_rgba(255,255,255,0.3),_inset_-2px_-2px_4px_rgba(0,0,0,0.1),_4px_6px_15px_rgba(132,156,169,0.4)]
                                    hover:bg-[#708A96] hover:-translate-y-0.5 active:translate-y-0 active:shadow-[inset_3px_3px_8px_rgba(0,0,0,0.2)] transition-all"
                            >
                                Tiến hành thanh toán
                            </button>

                            {/* Continue shopping */}
                            <button
                                onClick={() => navigate("/products")}
                                className="w-full py-3 rounded-2xl text-[#849CA9] font-medium text-sm transition-all hover:bg-[#DED9D0]/40"
                            >
                                Tiếp tục mua sắm
                            </button>
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};

export default Cart;
