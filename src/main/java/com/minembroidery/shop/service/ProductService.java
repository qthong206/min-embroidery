package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.ProductRequest;
import com.minembroidery.shop.dto.ProductResponse;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.ProductImage;
import com.minembroidery.shop.entity.SizeOption;
import com.minembroidery.shop.repository.CategoryRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.SizeOptionRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class ProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final SizeOptionRepository sizeOptionRepository;

    public ProductService(ProductRepository productRepository,
                          CategoryRepository categoryRepository,
                          SizeOptionRepository sizeOptionRepository) {
        this.productRepository = productRepository;
        this.categoryRepository = categoryRepository;
        this.sizeOptionRepository = sizeOptionRepository;
    }

    public List<ProductResponse> getAll() {
        return productRepository.findByIsActiveTrue().stream()
                .map(this::toResponse)
                .toList();
    }

    public List<ProductResponse> getByCategory(Long categoryId) {
        return productRepository.findByCategoryId(categoryId).stream()
                .map(this::toResponse)
                .toList();
    }

    public List<ProductResponse> search(String keyword) {
        return productRepository.searchByKeyword(keyword).stream()
                .map(this::toResponse)
                .toList();
    }

    public ProductResponse getById(Long id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sản phẩm"));
        return toResponse(product);
    }

    public ProductResponse create(ProductRequest request) {
        Product product = new Product();
        applyRequest(product, request);
        Product saved = productRepository.save(product);

        if (request.getSubImages() != null) {
            saveSubImages(saved, request.getSubImages());
        }
        return toResponse(saved);
    }

    public ProductResponse update(Long id, ProductRequest request) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sản phẩm"));
        applyRequest(product, request);
        Product saved = productRepository.save(product);

        if (request.getSubImages() != null) {
            saved.getImages().clear();
            saveSubImages(saved, request.getSubImages());
        }
        return toResponse(saved);
    }

    public void delete(Long id) {
        if (!productRepository.existsById(id)) {
            throw new IllegalArgumentException("Không tìm thấy sản phẩm");
        }
        productRepository.deleteById(id);
    }

    private void saveSubImages(Product product, List<String> urls) {
        List<ProductImage> images = new ArrayList<>();
        for (String url : urls) {
            ProductImage img = new ProductImage();
            img.setProduct(product);
            img.setImageUrl(url);
            images.add(img);
        }
        product.setImages(images);
        productRepository.save(product);
    }

    private void applyRequest(Product product, ProductRequest request) {
        product.setName(request.getName());
        product.setDescription(request.getDescription());
        product.setMainImage(request.getMainImage());
        product.setVideoUrl(request.getVideoUrl());
        product.setPrice(request.getPrice());
        product.setSize(request.getSize());
        product.setStock(request.getStock() != null ? request.getStock() : 0);
        product.setTrongLuongRieng(request.getTrongLuongRieng());
        product.setCompletionTime(request.getCompletionTime());
        product.setCustomerNote(request.getCustomerNote());
        product.setAdminNote(request.getAdminNote());
        product.setDiscountPercent(request.getDiscountPercent() != null ? request.getDiscountPercent() : 0.0);
        product.setEnableDiscount(request.getEnableDiscount() != null ? request.getEnableDiscount() : false);
        product.setIsNew(request.getIsNew() != null ? request.getIsNew() : false);
        product.setIsActive(request.getIsActive() != null ? request.getIsActive() : true);

        if (request.getCategoryId() != null) {
            Category category = categoryRepository.findById(request.getCategoryId())
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy danh mục"));
            product.setCategory(category);
        }

        if (request.getSizeOptionId() != null) {
            SizeOption sizeOption = sizeOptionRepository.findById(request.getSizeOptionId())
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy size"));
            product.setSizeOption(sizeOption);
        }
    }

    private ProductResponse toResponse(Product p) {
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
                p.getSize(),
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