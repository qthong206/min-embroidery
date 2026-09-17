import { createContext, useContext, useState, useEffect } from "react";
import api from "../services/api";
import { useAuth } from "./AuthContext";

const CartContext = createContext(null);

export function CartProvider({ children }) {
    const { user } = useAuth();
    const [cart, setCart] = useState({ items: [], totalAmount: 0 });

    const refreshCart = async () => {
        if (!user) {
            setCart({ items: [], totalAmount: 0 });
            return;
        }
        try {
            const res = await api.get("/cart");
            setCart(res.data);
        } catch (err) {
            console.error("Lỗi tải giỏ hàng:", err);
        }
    };

    useEffect(() => {
        refreshCart();
    }, [user]);

    const addToCart = async (productId, quantity = 1) => {
        if (!user) {
            throw new Error("NOT_LOGGED_IN");
        }
        await api.post("/cart/items", { productId, quantity });
        await refreshCart();
    };

    const updateCartItem = async (itemId, quantity) => {
        await api.put(`/cart/items/${itemId}`, { quantity });
        await refreshCart();
    };

    const removeCartItem = async (itemId) => {
        await api.delete(`/cart/items/${itemId}`);
        await refreshCart();
    };

    const clearCart = async () => {
        await api.delete("/cart");
        await refreshCart();
    };

    const totalQuantity = cart.items?.reduce((sum, item) => sum + item.quantity, 0) || 0;

    return (
        <CartContext.Provider value={{
            cart, totalQuantity, refreshCart,
            addToCart, updateCartItem, removeCartItem, clearCart
        }}>
            {children}
        </CartContext.Provider>
    );
}

export function useCart() {
    return useContext(CartContext);
}