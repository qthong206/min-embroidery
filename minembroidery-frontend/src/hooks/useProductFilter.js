import { apiError } from "../services/apiError";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useRef } from "react";
import { productSearchApi } from "../services/productSearchApi";

export function useProductFilter() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [catalogProducts, setCatalogProducts] = useState([]);
    const [catalogError, setCatalogError] = useState(null);
    const catalogRequest = useRef(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [categoriesLoaded, setCategoriesLoaded] = useState(false);
    const [reloadVersion, setReloadVersion] = useState(0);
    const requestId = useRef(0);

    const selectedCategory = searchParams.get("category") || "Tất cả";
    const keyword = searchParams.get("keyword") || "";
    const sort = ["price-asc", "price-desc"].includes(searchParams.get("sort")) ? searchParams.get("sort") : "original";
    const price = ["under100", "100to300", "over300"].includes(searchParams.get("price")) ? searchParams.get("price") : "all";
    const setClientFilter = (name, value, defaultValue) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            if (value === defaultValue) next.delete(name);
            else next.set(name, value);
            return next;
        });
    };

    // The existing unpaginated endpoint supplies counts; share this promise with the
    // unfiltered listing. Client sort/price never enter an API request or dependency.
    useEffect(() => {
        let active = true;
        const request = productSearchApi.getProducts();
        catalogRequest.current = request;
        request.then((data) => {
            if (active) { setCatalogProducts(data); setCatalogError(null); }
        }).catch((err) => {
            if (active) setCatalogError(apiError(err).message || "Không thể tải sản phẩm.");
        });
        return () => { active = false; };
    }, [reloadVersion]);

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

        const request = selectedCategory === "Tất cả" && !keyword.trim() && catalogRequest.current
            ? catalogRequest.current
            : productSearchApi.getProducts({ keyword, categoryId: selectedCat?.id });
        request.then((data) => {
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
        return () => { if (currentRequest === requestId.current) requestId.current += 1; };
    }, [selectedCategory, keyword, categories, categoriesLoaded, reloadVersion]);

    const filteredProducts = useMemo(() => filterCatalogueProducts(products, sort, price), [products, sort, price]);
    const categoryCounts = useMemo(() => {
        const counts = new Map();
        for (const product of catalogProducts) counts.set(product.categoryId, (counts.get(product.categoryId) || 0) + 1);
        return counts;
    }, [catalogProducts]);

    return {
        categories, categoryCounts, totalCount: catalogProducts.length,
        sort, setSort: (value) => setClientFilter("sort", value, "original"),
        price, setPrice: (value) => setClientFilter("price", value, "all"),
        selectedCategory, setSelectedCategory,
        keyword, setKeyword,
        loading, error: error || catalogError, retry: () => setReloadVersion((value) => value + 1), filteredProducts,
    };
}


// Only the already loaded result list is filtered/sorted; never mutate API order.
export function filterCatalogueProducts(products, sort = "original", price = "all") {
    const effectivePrice = (product) => product.enableDiscount && product.discountPercent > 0
        ? product.price * (1 - product.discountPercent / 100) : product.price;
    const visible = products.filter((product) => {
        const amount = effectivePrice(product);
        if (price === "under100") return amount < 100000;
        if (price === "100to300") return amount >= 100000 && amount <= 300000;
        if (price === "over300") return amount > 300000;
        return true;
    });
    if (sort === "price-asc") visible.sort((a, b) => effectivePrice(a) - effectivePrice(b));
    if (sort === "price-desc") visible.sort((a, b) => effectivePrice(b) - effectivePrice(a));
    return visible;
}
