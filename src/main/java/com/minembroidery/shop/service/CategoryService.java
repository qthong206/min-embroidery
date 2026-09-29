package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.CategoryRequest;
import com.minembroidery.shop.dto.CategoryResponse;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.exception.CategoryException;
import com.minembroidery.shop.repository.CategoryRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.SizeOptionRepository;
import org.springframework.stereotype.Service;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;
    private final SizeOptionRepository sizeOptionRepository;
    private final ApplicationEventPublisher events;

    public CategoryService(CategoryRepository categoryRepository, ProductRepository productRepository,
                           SizeOptionRepository sizeOptionRepository, ApplicationEventPublisher events) {
        this.categoryRepository = categoryRepository;
        this.productRepository = productRepository;
        this.sizeOptionRepository = sizeOptionRepository;
        this.events = events;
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
        String previousName = category.getName();
        applyRequest(category, request);
        Category saved = categoryRepository.save(category);
        if (!java.util.Objects.equals(previousName, saved.getName())) {
            events.publishEvent(new CategoryRenamedEvent(saved.getId()));
        }
        return toResponse(saved);
    }

    public void delete(Long id) {
        if (!categoryRepository.existsById(id)) {
            throw new CategoryException(404, "CATEGORY_NOT_FOUND", "Không tìm thấy danh mục.");
        }
        if (productRepository.existsByCategoryId(id)) {
            throw new CategoryException(400, "CATEGORY_IN_USE", "Không thể xóa danh mục đang có sản phẩm.");
        }
        if (sizeOptionRepository.existsByCategoryId(id)) {
            throw new CategoryException(400, "CATEGORY_HAS_SIZES", "Không thể xóa danh mục đang có kích thước.");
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
        if (request.getTrongLuongMacDinh() == null || request.getTrongLuongMacDinh() <= 0) {
            throw new CategoryException(400, "VALIDATION_ERROR",
                    "Khối lượng mặc định phải là số nguyên dương.");
        }
        category.setTrongLuongMacDinh(request.getTrongLuongMacDinh());
        category.setIsNew(request.getIsNew() != null ? request.getIsNew() : false);

    }

    private CategoryResponse toResponse(Category c) {
        return new CategoryResponse(
                c.getId(),
                c.getName(),
                c.getDescription(),
                c.getTrongLuongMacDinh(),
                c.getIsNew()
        );
    }
}
