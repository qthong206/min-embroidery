import { apiError } from "../services/apiError";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "../contexts/CartContext";

const Cart = () => {
    const { cart, error: cartError, updateCartItem, removeCartItem, clearCart } = useCart();
    const navigate = useNavigate();
    const [error, setError] = useState(null);
    const [updatingId, setUpdatingId] = useState(null);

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

    if (cartError) return <div role="alert" className="pt-28 p-6">{cartError.message}</div>;
    if (items.length === 0) {
        return (
            <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[60rem] w-full mx-auto flex flex-col items-center justify-center gap-6 text-center min-h-[50vh]">
                <h1 className="text-2xl font-serif text-[#332E29]">Giỏ hàng của bạn đang trống</h1>
                <button
                    onClick={() => navigate("/products")}
                    className="px-8 py-3 rounded-full text-sm font-bold text-white bg-[#849CA9] hover:bg-[#71889] transition-colors"
                >
                    Khám phá sản phẩm
                </button>
            </div>
        );
    }

    return (
        <div className="pt-28 pb-16 px-3 sm:px-6 lg:px-8 max-w-[70rem] w-full mx-auto flex flex-col gap-8 animate-fadeIn">
            <div className="flex justify-between items-end border-b border-[#DED9D0]/50 pb-4">
                <h1 className="text-2xl font-serif text-[#332E29]">Giỏ hàng</h1>
                {error && <p role="alert">{error}</p>}
                <button
                    onClick={() => clearCart().catch(err => setError(apiError(err).message))}
                    className="text-sm text-[#A39B8F] hover:text-[#D48A7A] transition-colors"
                >
                    Xóa toàn bộ
                </button>
            </div>

            <div className="flex flex-col gap-4">
                {items.map((item) => (
                    <div
                        key={item.id}
                        className="flex items-center gap-4 bg-[#FDFCFB] rounded-2xl p-4 shadow-[4px_4px_14px_rgba(135,125,110,0.08)]"
                    >
                        <img
                            src={item.productImage}
                            alt={item.productName}
                            className="w-20 h-20 rounded-xl object-cover flex-shrink-0"
                            onError={(e) => { e.target.src = "https://placehold.co/100x100?text=MIN+EMBROIDERY"; }}
                        />

                        <div className="flex-1 min-w-0">
                            <h3 className="text-sm font-semibold text-[#332E29] truncate">{item.productName}</h3>
                            <p className="text-sm font-mono text-[#7A7369] mt-1">
                                {item.productPrice.toLocaleString("vi-VN")}đ
                            </p>
                        </div>

                        <div className="flex items-center border border-[#DED9D0] rounded-full overflow-hidden flex-shrink-0">
                            <button
                                onClick={() => handleQuantityChange(item, -1)}
                                disabled={updatingId === item.id}
                                className="w-8 h-8 flex items-center justify-center text-[#7A7369] hover:bg-[#F3EFEB] disabled:opacity-50"
                            >
                                −
                            </button>
                            <span className="w-8 text-center text-sm font-semibold">{item.quantity}</span>
                            <button
                                onClick={() => handleQuantityChange(item, 1)}
                                disabled={updatingId === item.id}
                                className="w-8 h-8 flex items-center justify-center text-[#7A7369] hover:bg-[#F3EFEB] disabled:opacity-50"
                            >
                                +
                            </button>
                        </div>

                        <span className="w-28 text-right text-sm font-bold font-mono text-[#332E29] flex-shrink-0">
                            {item.subtotal.toLocaleString("vi-VN")}đ
                        </span>

                        <button
                            onClick={() => handleRemove(item)}
                            disabled={updatingId === item.id}
                            className="text-[#A39B8F] hover:text-[#D48A7A] transition-colors flex-shrink-0"
                            aria-label="Xóa sản phẩm"
                        >
                            ✕
                        </button>
                    </div>
                ))}
            </div>

            <div className="flex justify-end items-center gap-6 border-t border-[#DED9D0]/50 pt-6">
                <span className="text-sm text-[#7A7369]">Tổng cộng:</span>
                <span className="text-2xl font-bold font-mono text-[#332E29]">
                    {cart.totalAmount.toLocaleString("vi-VN")}đ
                </span>
            </div>

            <button
                onClick={() => navigate("/checkout")}
                className="w-full py-4 rounded-full text-sm font-bold text-white bg-[#849CA9] hover:bg-[#71889] transition-colors"
            >
                Tiến hành thanh toán
            </button>
        </div>
    );
};

export default Cart;