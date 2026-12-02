import { apiError } from "../services/apiError";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useRef } from "react";
import { productSearchApi } from "../services/productSearchApi";

export function useProductFilter() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [categoriesLoaded, setCategoriesLoaded] = useState(false);
    const [reloadVersion, setReloadVersion] = useState(0);
    const requestId = useRef(0);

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
        productSearchApi.getCategories()
            .then(setCategories)
            .catch((err) => console.error("Lỗi tải danh mục:", apiError(err).code))
            .finally(() => setCategoriesLoaded(true));
    }, []);

    // Lấy sản phẩm mỗi khi filter (hoặc danh mục) thay đổi
    useEffect(() => {
        if (selectedCategory !== "Tất cả" && !categoriesLoaded) return;
        const currentRequest = ++requestId.current;
        setLoading(true);
        setError(null);
        const selectedCat = categories.find((c) => c.name === selectedCategory);

        productSearchApi.getProducts({ keyword, categoryId: selectedCat?.id })
            .then((data) => {
                if (currentRequest === requestId.current) setProducts(data);
            })
            .catch((err) => {
                if (currentRequest === requestId.current) {
                    setError(apiError(err).message || "Không thể tải sản phẩm.");
                }
            })
            .finally(() => {
                if (currentRequest === requestId.current) setLoading(false);
            });
    }, [selectedCategory, keyword, categories, categoriesLoaded, reloadVersion]);

    const filteredProducts = useMemo(() => products, [products]);

    return {
        categories,
        selectedCategory, setSelectedCategory,
        keyword, setKeyword,
        loading, error, retry: () => setReloadVersion((value) => value + 1), filteredProducts,
    };
}
