import { apiError } from "../services/apiError";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../services/api";

export function useProductFilter() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);

    const selectedCategory = searchParams.get("category") || "Tất cả";
    const keyword = searchParams.get("keyword") || "";

    const setSelectedCategory = (name) => {
        const next = new URLSearchParams(searchParams);
        if (name === "Tất cả") next.delete("category");
        else next.set("category", name);
        setSearchParams(next);
    };

    const setKeyword = (value) => {
        const next = new URLSearchParams(searchParams);
        if (!value.trim()) next.delete("keyword");
        else next.set("keyword", value);
        setSearchParams(next);
    };

    // Lấy danh mục 1 lần khi mount
    useEffect(() => {
        api.get("/categories")
            .then((res) => setCategories(res.data || []))
            .catch((err) => console.error("Lỗi tải danh mục:", apiError(err).code));
    }, []);

    // Lấy sản phẩm mỗi khi filter (hoặc danh mục) thay đổi
    useEffect(() => {
        setLoading(true);
        const selectedCat = categories.find((c) => c.name === selectedCategory);
        const params = {};
        if (selectedCat) params.categoryId = selectedCat.id;
        if (keyword.trim()) params.keyword = keyword.trim();

        api.get("/products", { params })
            .then((res) => setProducts(res.data || []))
            .catch((err) => console.error("Lỗi tải sản phẩm:", apiError(err).code))
            .finally(() => setLoading(false));
    }, [selectedCategory, keyword, categories]);

    const filteredProducts = useMemo(() => products, [products]);

    return {
        categories,
        selectedCategory, setSelectedCategory,
        keyword, setKeyword,
        loading, filteredProducts,
    };
}