package com.minembroidery.shop.recommendation;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.dto.CategoryRequest;
import com.minembroidery.shop.dto.ProductRequest;
import com.minembroidery.shop.repository.CategoryRepository;
import com.minembroidery.shop.repository.ProductEmbeddingRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.service.EmbeddingProvider;
import com.minembroidery.shop.service.EmbeddingProviderException;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.ProductEmbeddingService;
import com.minembroidery.shop.service.ProductService;
import com.minembroidery.shop.service.CategoryService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:embedding-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
class ProductEmbeddingIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;
    @MockitoBean EmbeddingProvider provider;

    @Autowired ProductEmbeddingService service;
    @Autowired ProductEmbeddingRepository stored;
    @Autowired ProductRepository products;
    @Autowired CategoryRepository categories;
    @Autowired ProductService productService;
    @Autowired CategoryService categoryService;

    @BeforeEach
    void setUp() {
        stored.deleteAll();
        products.deleteAll();
        categories.deleteAll();
        reset(provider);
        when(provider.embed(anyString())).thenReturn(new double[]{1, 0.5, -0.25});
    }

    @Test
    void canonicalHashIsStableForWhitespaceAndIgnoresNonSemanticFields() {
        Category category = new Category();
        category.setName(" Tranh   thêu ");
        Product product = product("  Đức  Mẹ\nHằng Cứu Giúp ", category);
        product.setDescription(" Mô  tả\t tiếng Việt ");
        String hash = service.contentHash(product);

        product.setName("Đức Mẹ Hằng Cứu Giúp");
        category.setName("Tranh thêu");
        product.setDescription("Mô tả tiếng Việt");
        product.setPrice(999D);
        product.setStock(0);
        product.setSize("XL");
        product.setIsActive(false);
        assertThat(service.contentHash(product)).isEqualTo(hash);
    }

    @Test
    void semanticContentAndCategoryRenameChangeHash() {
        Category category = new Category();
        category.setName("Tranh thêu");
        Product product = product("Tên", category);
        product.setDescription("Mô tả");
        String original = service.contentHash(product);
        product.setName("Tên mới");
        assertThat(service.contentHash(product)).isNotEqualTo(original);
        product.setName("Tên");
        product.setDescription("Mô tả mới");
        assertThat(service.contentHash(product)).isNotEqualTo(original);
        product.setDescription("Mô tả");
        category.setName("Danh mục mới");
        assertThat(service.contentHash(product)).isNotEqualTo(original);
    }

    @Test
    void validVectorIsIdempotentAndStaleMetadataRegenerates() {
        Product product = saveProduct("A");
        assertThat(service.ensureEmbedding(product.getId())).isEqualTo(ProductEmbeddingService.GenerationResult.GENERATED);
        assertThat(service.ensureEmbedding(product.getId())).isEqualTo(ProductEmbeddingService.GenerationResult.ALREADY_VALID);
        verify(provider, times(1)).embed(anyString());

        var embedding = stored.findByProductId(product.getId()).orElseThrow();
        embedding.setEmbeddingVersion("old");
        stored.saveAndFlush(embedding);
        assertThat(service.ensureEmbedding(product.getId())).isEqualTo(ProductEmbeddingService.GenerationResult.GENERATED);
        verify(provider, times(2)).embed(anyString());

        embedding = stored.findByProductId(product.getId()).orElseThrow();
        embedding.setEmbeddingDimension(99);
        stored.saveAndFlush(embedding);
        service.ensureEmbedding(product.getId());
        verify(provider, times(3)).embed(anyString());
    }

    @Test
    void staleProviderResponseCannotOverwriteNewerContent() {
        Product product = saveProduct("A");
        when(provider.embed(anyString())).thenAnswer(invocation -> {
            Product changed = products.findById(product.getId()).orElseThrow();
            changed.setName("B");
            products.saveAndFlush(changed);
            return new double[]{0.2, 0.4};
        });
        assertThat(service.ensureEmbedding(product.getId()))
                .isEqualTo(ProductEmbeddingService.GenerationResult.STALE_RESPONSE_DISCARDED);
        assertThat(stored.findByProductId(product.getId())).isEmpty();
    }

    @Test
    void providerFailureKeepsValidCacheAndMissingCacheFailsOnlyGeneration() {
        Product cached = saveProduct("Cached");
        service.ensureEmbedding(cached.getId());
        reset(provider);
        when(provider.embed(anyString())).thenThrow(new EmbeddingProviderException("down"));
        assertThat(service.ensureEmbedding(cached.getId()))
                .isEqualTo(ProductEmbeddingService.GenerationResult.ALREADY_VALID);
        verify(provider, never()).embed(anyString());

        Product missing = saveProduct("Missing");
        assertThatThrownBy(() -> service.ensureEmbedding(missing.getId()))
                .isInstanceOf(EmbeddingProviderException.class);
        assertThat(stored.findByProductId(missing.getId())).isEmpty();
        assertThat(service.loadValid(cached)).isPresent();
    }

    @Test
    void secondBackfillSkipsAllValidVectors() {
        saveProduct("A");
        saveProduct("B");
        assertThat(service.backfill().generated()).isEqualTo(2);
        clearInvocations(provider);
        assertThat(service.backfill().alreadyValid()).isEqualTo(2);
        verify(provider, never()).embed(anyString());
    }

    @Test
    void productCrudIsFailureIsolatedAndOnlySemanticChangesCallProvider() {
        Category category = new Category();
        category.setName("Danh mục CRUD");
        category = categories.saveAndFlush(category);
        ProductRequest create = request("Sản phẩm", "Mô tả", category.getId(), 100D, 2);
        Long id = productService.create(create).getId();
        verify(provider).embed(anyString());

        clearInvocations(provider);
        ProductRequest priceOnly = request("Sản phẩm", "Mô tả", category.getId(), 200D, 9);
        productService.update(id, priceOnly);
        verify(provider, never()).embed(anyString());

        ProductRequest semantic = request("Sản phẩm mới", "Mô tả", category.getId(), 200D, 9);
        productService.update(id, semantic);
        verify(provider).embed(anyString());

        when(provider.embed(anyString())).thenThrow(new EmbeddingProviderException("down"));
        ProductRequest unavailable = request("Vẫn lưu được", "Mô tả", category.getId(), 300D, 1);
        assertThat(productService.create(unavailable).getName()).isEqualTo("Vẫn lưu được");
        assertThat(products.findAll()).extracting(Product::getName).contains("Vẫn lưu được");
    }

    @Test
    void categoryRenameRegeneratesAffectedProducts() {
        Product product = saveProduct("Theo danh mục");
        service.ensureEmbedding(product.getId());
        clearInvocations(provider);
        CategoryRequest request = new CategoryRequest();
        request.setName("Danh mục đã đổi");
        request.setTrongLuongMacDinh(500);
        request.setIsNew(false);
        categoryService.update(product.getCategory().getId(), request);
        verify(provider).embed(anyString());
        assertThat(service.loadValid(products.findByIdWithCategory(product.getId()).orElseThrow())).isPresent();
    }

    private Product saveProduct(String name) {
        Category category = categories.findAll().stream().findFirst().orElseGet(() -> {
            Category created = new Category();
            created.setName("Danh mục");
            return categories.saveAndFlush(created);
        });
        return products.saveAndFlush(product(name, category));
    }

    private Product product(String name, Category category) {
        Product result = new Product();
        result.setName(name);
        result.setDescription("Mô tả");
        result.setCategory(category);
        result.setPrice(100D);
        result.setStock(1);
        result.setIsActive(true);
        return result;
    }

    private ProductRequest request(String name, String description, Long categoryId, double price, int stock) {
        ProductRequest request = new ProductRequest();
        request.setName(name);
        request.setDescription(description);
        request.setCategoryId(categoryId);
        request.setPrice(price);
        request.setStock(stock);
        request.setDiscountPercent(0D);
        request.setIsActive(true);
        return request;
    }
}
