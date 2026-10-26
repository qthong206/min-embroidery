package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.ProductRequest;
import com.minembroidery.shop.dto.ProductResponse;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.ProductImage;
import com.minembroidery.shop.entity.SizeOption;
import com.minembroidery.shop.exception.ProductException;
import com.minembroidery.shop.repository.*;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
@Transactional
public class ProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final SizeOptionRepository sizeOptionRepository;
    private final OrderItemRepository orderItemRepository;
    private final CartItemRepository cartItemRepository;
    private final ReviewRepository reviewRepository;
    private final ProductRecommendationRepository productRecommendationRepository;
    private final ProductEmbeddingRepository productEmbeddingRepository;
    private final UserBehaviorLogRepository userBehaviorLogRepository;
    private final ApplicationEventPublisher events;

    public ProductService(ProductRepository productRepository,
                          CategoryRepository categoryRepository,
                          SizeOptionRepository sizeOptionRepository,
                          OrderItemRepository orderItemRepository,
                          CartItemRepository cartItemRepository,
                          ReviewRepository reviewRepository,
                          ProductRecommendationRepository productRecommendationRepository,
                          ProductEmbeddingRepository productEmbeddingRepository,
                          UserBehaviorLogRepository userBehaviorLogRepository,
                          ApplicationEventPublisher events) {
        this.productRepository = productRepository;
        this.categoryRepository = categoryRepository;
        this.sizeOptionRepository = sizeOptionRepository;
        this.orderItemRepository = orderItemRepository;
        this.cartItemRepository = cartItemRepository;
        this.reviewRepository = reviewRepository;
        this.productRecommendationRepository = productRecommendationRepository;
        this.productEmbeddingRepository = productEmbeddingRepository;
        this.userBehaviorLogRepository = userBehaviorLogRepository;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> getAll() {
        return productRepository.findByIsActiveTrue().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> getAllForAdmin() {
        return productRepository.findAll(Sort.by(Sort.Direction.DESC, "id")).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> getByCategory(Long categoryId) {
        return productRepository.findByCategoryId(categoryId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> search(String keyword) {
        return searchVisible(null, keyword);
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> searchVisible(Long categoryId, String keyword) {
        String normalized = keyword == null ? null : keyword.trim();
        if (normalized != null && normalized.length() > 100) {
            throw new ProductException(400, "SEARCH_KEYWORD_TOO_LONG",
                    "Từ khóa tìm kiếm không được vượt quá 100 ký tự.");
        }
        if (normalized != null && normalized.isEmpty()) normalized = null;
        return productRepository.searchVisible(categoryId, normalized).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ProductResponse getById(Long id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm."));
        return toResponse(product);
    }

    /**
     * Tạo sản phẩm và phát sự kiện để embedding được sinh sau khi transaction commit thành công.
     */
    public ProductResponse create(ProductRequest request) {
        Product product = new Product();
        applyRequest(product, request);
        Product saved = productRepository.save(product);

        if (request.getSubImages() != null) {
            updateSubImages(saved, request.getSubImages());
            saved = productRepository.save(saved);
        }
        // Handler AFTER_COMMIT sẽ kiểm tra/tạo embedding; không gọi Gemini trong transaction lưu Product.
        events.publishEvent(new ProductContentChangedEvent(saved.getId()));
        return toResponse(saved);
    }

    /**
     * Cập nhật sản phẩm và yêu cầu kiểm tra lại embedding sau khi transaction commit.
     * ProductEmbeddingService sẽ bỏ qua việc gọi provider nếu nội dung semantic không đổi.
     */
    public ProductResponse update(Long id, ProductRequest request) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm."));
        applyRequest(product, request);

        if (request.getSubImages() != null) {
            updateSubImages(product, request.getSubImages());
        }
        Product saved = productRepository.save(product);
        // Chỉ gửi productId; việc so hash và sinh vector thuộc ProductEmbeddingService.
        events.publishEvent(new ProductContentChangedEvent(saved.getId()));
        return toResponse(saved);
    }

    public void delete(Long id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new ProductException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm."));

        if (orderItemRepository.existsByProductId(id)
                || cartItemRepository.existsByProductId(id)
                || reviewRepository.existsByProductId(id)
                || productRecommendationRepository.existsByProductId(id)
                || productRecommendationRepository.existsByRecommendedProductId(id)
                || productEmbeddingRepository.existsByProductId(id)
                || userBehaviorLogRepository.existsByProductId(id)) {
            throw new ProductException(400, "PRODUCT_IN_USE",
                    "Không thể xóa sản phẩm đang được sử dụng. Vui lòng chuyển sản phẩm sang trạng thái Ngừng bán.");
        }

        productRepository.delete(product);
    }

    private void updateSubImages(Product product, List<String> urls) {
        if (product.getImages() == null) {
            product.setImages(new ArrayList<>());
        } else {
            product.getImages().clear();
        }
        for (String url : urls) {
            if (url != null && !url.isBlank()) {
                ProductImage img = new ProductImage();
                img.setProduct(product);
                img.setImageUrl(url.trim());
                product.getImages().add(img);
            }
        }
    }

    private void applyRequest(Product product, ProductRequest request) {
        Long previousCategoryId = product.getCategory() != null ? product.getCategory().getId() : null;
        String trimmedName = request.getName() != null ? request.getName().trim() : "";
        if (trimmedName.isEmpty()) {
            throw new ProductException(400, "INVALID_PRODUCT_DATA", "Tên sản phẩm không được để trống.");
        }
        product.setName(trimmedName);

        if (request.getPrice() == null || request.getPrice() < 0) {
            throw new ProductException(400, "INVALID_PRODUCT_DATA", "Giá sản phẩm phải lớn hơn hoặc bằng 0.");
        }
        product.setPrice(request.getPrice());

        if (request.getStock() != null && request.getStock() < 0) {
            throw new ProductException(400, "INVALID_PRODUCT_DATA", "Số lượng tồn kho không được âm.");
        }
        product.setStock(request.getStock() != null ? request.getStock() : 0);

        if (request.getDiscountPercent() != null && (request.getDiscountPercent() < 0 || request.getDiscountPercent() > 100)) {
            throw new ProductException(400, "INVALID_PRODUCT_DATA", "Phần trăm giảm giá phải từ 0 đến 100.");
        }
        product.setDiscountPercent(request.getDiscountPercent() != null ? request.getDiscountPercent() : 0.0);

        if (request.getTrongLuongRieng() != null && request.getTrongLuongRieng() < 0) {
            throw new ProductException(400, "INVALID_PRODUCT_DATA", "Trọng lượng riêng không được âm.");
        }
        product.setTrongLuongRieng(request.getTrongLuongRieng());

        product.setDescription(request.getDescription() != null ? request.getDescription().trim() : null);
        product.setMainImage(request.getMainImage() != null ? request.getMainImage().trim() : null);
        product.setVideoUrl(request.getVideoUrl() != null ? request.getVideoUrl().trim() : null);
        product.setCompletionTime(request.getCompletionTime() != null ? request.getCompletionTime().trim() : null);
        product.setCustomerNote(request.getCustomerNote() != null ? request.getCustomerNote().trim() : null);
        product.setAdminNote(request.getAdminNote() != null ? request.getAdminNote().trim() : null);
        product.setEnableDiscount(request.getEnableDiscount() != null ? request.getEnableDiscount() : false);
        product.setIsNew(request.getIsNew() != null ? request.getIsNew() : false);
        product.setIsActive(request.getIsActive() != null ? request.getIsActive() : true);

        if (request.getCategoryId() != null) {
            Category category = categoryRepository.findById(request.getCategoryId())
                    .orElseThrow(() -> new ProductException(400, "CATEGORY_NOT_FOUND", "Không tìm thấy danh mục."));
            product.setCategory(category);
        } else {
            product.setCategory(null);
        }
        Long nextCategoryId = product.getCategory() != null ? product.getCategory().getId() : null;
        boolean categoryChanged = !java.util.Objects.equals(previousCategoryId, nextCategoryId);

        if (request.getSizeOptionId() != null) {
            SizeOption sizeOption = sizeOptionRepository.findById(request.getSizeOptionId())
                    .orElseThrow(() -> new ProductException(400, "SIZE_OPTION_NOT_FOUND", "Không tìm thấy kích thước."));
            if (product.getCategory() == null || sizeOption.getCategory() == null
                    || !product.getCategory().getId().equals(sizeOption.getCategory().getId())) {
                throw new ProductException(400, "SIZE_CATEGORY_MISMATCH",
                        "Kích thước không thuộc danh mục đã chọn.");
            }
            product.setSizeOption(sizeOption);
        } else {
            product.setSizeOption(null);
            if (categoryChanged) {
                product.setSize(null);
            }
        }
    }

    ProductResponse toResponse(Product p) {
        List<String> subImages = p.getImages() != null
                ? p.getImages().stream().map(ProductImage::getImageUrl).toList()
                : List.of();

        return new ProductResponse(
                p.getId(),
                p.getName(),
                p.getDescription(),
                p.getMainImage(),
                subImages,
                p.getVideoUrl(),
                p.getPrice(),
                p.getSizeOption() != null ? p.getSizeOption().getName() : p.getSize(),
                p.getSizeOption() != null ? p.getSizeOption().getId() : null,
                p.getSizeOption() != null ? p.getSizeOption().getName() : null,
                p.getCategory() != null ? p.getCategory().getId() : null,
                p.getCategory() != null ? p.getCategory().getName() : null,
                p.getStock(),
                p.getTrongLuongRieng(),
                p.getCompletionTime(),
                p.getCustomerNote(),
                p.getAdminNote(),
                p.getDiscountPercent(),
                p.getEnableDiscount(),
                p.getIsNew(),
                p.getIsActive()
        );
    }
}
