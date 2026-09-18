package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.CategoryRequest;
import com.minembroidery.shop.dto.CategoryResponse;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.exception.CategoryException;
import com.minembroidery.shop.repository.CategoryRepository;
import com.minembroidery.shop.repository.ProductRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@Transactional
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;

    public CategoryService(CategoryRepository categoryRepository, ProductRepository productRepository) {
        this.categoryRepository = categoryRepository;
        this.productRepository = productRepository;
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> getAll() {
        return categoryRepository.findAll().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public CategoryResponse getById(Long id) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new CategoryException(404, "CATEGORY_NOT_FOUND", "Không tìm thấy danh mục."));
        return toResponse(category);
    }

    public CategoryResponse create(CategoryRequest request) {
        Category category = new Category();
        applyRequest(category, request);
        return toResponse(categoryRepository.save(category));
    }

    public CategoryResponse update(Long id, CategoryRequest request) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new CategoryException(404, "CATEGORY_NOT_FOUND", "Không tìm thấy danh mục."));
        applyRequest(category, request);
        return toResponse(categoryRepository.save(category));
    }

    public void delete(Long id) {
        if (!categoryRepository.existsById(id)) {
            throw new CategoryException(404, "CATEGORY_NOT_FOUND", "Không tìm thấy danh mục.");
        }
        if (productRepository.existsByCategoryId(id)) {
            throw new CategoryException(400, "CATEGORY_IN_USE", "Không thể xóa danh mục đang có sản phẩm.");
        }
        if (categoryRepository.existsByParentId(id)) {
            throw new CategoryException(400, "CATEGORY_HAS_CHILDREN", "Không thể xóa danh mục đang có danh mục con.");
        }
        categoryRepository.deleteById(id);
    }

    private void applyRequest(Category category, CategoryRequest request) {
        String trimmedName = request.getName() != null ? request.getName().trim() : "";
        if (trimmedName.isEmpty()) {
            throw new CategoryException(400, "VALIDATION_ERROR", "Tên danh mục không được để trống.");
        }
        category.setName(trimmedName);
        category.setDescription(request.getDescription() != null ? request.getDescription().trim() : null);
        category.setProductType(request.getProductType() != null && !request.getProductType().isBlank()
                ? request.getProductType().trim().toUpperCase() : null);
        category.setTrongLuongMacDinh(request.getTrongLuongMacDinh() != null ? request.getTrongLuongMacDinh() : 500);
        category.setIsNew(request.getIsNew() != null ? request.getIsNew() : false);

        if (request.getParentId() != null) {
            Category parent = categoryRepository.findById(request.getParentId())
                    .orElseThrow(() -> new CategoryException(400, "PARENT_CATEGORY_NOT_FOUND", "Không tìm thấy danh mục cha."));

            if (category.getId() != null) {
                Category current = parent;
                Set<Long> visited = new HashSet<>();
                while (current != null) {
                    if (category.getId().equals(current.getId())) {
                        throw new CategoryException(400, "INVALID_PARENT_CATEGORY", "Danh mục cha không hợp lệ vì sẽ tạo vòng lặp phân cấp.");
                    }
                    if (!visited.add(current.getId())) {
                        break;
                    }
                    current = current.getParent();
                }
            }

            category.setParent(parent);
        } else {
            category.setParent(null);
        }
    }

    private CategoryResponse toResponse(Category c) {
        return new CategoryResponse(
                c.getId(),
                c.getName(),
                c.getDescription(),
                c.getProductType(),
                c.getTrongLuongMacDinh(),
                c.getIsNew(),
                c.getParent() != null ? c.getParent().getId() : null,
                c.getParent() != null ? c.getParent().getName() : null
        );
    }
}