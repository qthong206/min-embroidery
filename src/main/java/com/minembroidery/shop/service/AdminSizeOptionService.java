package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.SizeOptionRequest;
import com.minembroidery.shop.dto.SizeOptionResponse;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.entity.SizeOption;
import com.minembroidery.shop.exception.SizeOptionException;
import com.minembroidery.shop.repository.CategoryRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.SizeOptionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class AdminSizeOptionService {
    private final SizeOptionRepository sizes;
    private final CategoryRepository categories;
    private final ProductRepository products;

    public AdminSizeOptionService(SizeOptionRepository sizes, CategoryRepository categories,
                                  ProductRepository products) {
        this.sizes = sizes;
        this.categories = categories;
        this.products = products;
    }

    @Transactional(readOnly = true)
    public List<SizeOptionResponse> getAll(Long categoryId) {
        List<SizeOption> result = categoryId == null
                ? sizes.findAllByOrderByCategoryNameAscNameAsc()
                : sizes.findByCategoryIdOrderByNameAsc(categoryId);
        return result.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public SizeOptionResponse getById(Long id) {
        return toResponse(find(id));
    }

    public SizeOptionResponse create(SizeOptionRequest request) {
        Category category = findCategory(request.getCategoryId());
        String name = normalizeName(request.getName());
        if (sizes.existsByCategoryIdAndNameIgnoreCase(category.getId(), name)) {
            throw new SizeOptionException(409, "SIZE_OPTION_DUPLICATE",
                    "Kích thước này đã tồn tại trong danh mục.");
        }
        SizeOption size = new SizeOption();
        apply(size, name, category);
        return toResponse(sizes.save(size));
    }

    public SizeOptionResponse update(Long id, SizeOptionRequest request) {
        SizeOption size = find(id);
        Category category = findCategory(request.getCategoryId());
        String name = normalizeName(request.getName());
        if (sizes.existsByCategoryIdAndNameIgnoreCaseAndIdNot(category.getId(), name, id)) {
            throw new SizeOptionException(409, "SIZE_OPTION_DUPLICATE",
                    "Kích thước này đã tồn tại trong danh mục.");
        }
        apply(size, name, category);
        return toResponse(sizes.save(size));
    }

    public void delete(Long id) {
        SizeOption size = find(id);
        if (products.existsBySizeOptionId(id)) {
            throw new SizeOptionException(400, "SIZE_OPTION_IN_USE",
                    "Không thể xóa kích thước đang được sản phẩm sử dụng.");
        }
        sizes.delete(size);
    }

    private SizeOption find(Long id) {
        return sizes.findById(id).orElseThrow(() ->
                new SizeOptionException(404, "SIZE_OPTION_NOT_FOUND", "Không tìm thấy kích thước."));
    }

    private Category findCategory(Long id) {
        return categories.findById(id).orElseThrow(() ->
                new SizeOptionException(400, "CATEGORY_NOT_FOUND", "Không tìm thấy danh mục."));
    }

    private String normalizeName(String value) {
        String name = value == null ? "" : value.trim();
        if (name.isEmpty()) {
            throw new SizeOptionException(400, "VALIDATION_ERROR", "Tên kích thước không được để trống.");
        }
        return name;
    }

    private void apply(SizeOption size, String name, Category category) {
        size.setName(name);
        size.setCategory(category);
        // Keep the legacy NOT NULL column populated without using it for size business rules.
        size.setProductType("CATEGORY_" + category.getId());
    }

    private SizeOptionResponse toResponse(SizeOption size) {
        return new SizeOptionResponse(
                size.getId(), size.getName(),
                size.getCategory() != null ? size.getCategory().getId() : null,
                size.getCategory() != null ? size.getCategory().getName() : null
        );
    }
}
