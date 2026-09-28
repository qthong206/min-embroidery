package com.minembroidery.shop.product;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.ProductRequest;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:product-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class ProductAdminIntegrationTests {

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired CategoryRepository categoryRepository;
    @Autowired SizeOptionRepository sizeOptionRepository;
    @Autowired ProductRepository productRepository;
    @Autowired ProductImageRepository productImageRepository;
    @Autowired OrderItemRepository orderItemRepository;
    @Autowired CartRepository cartRepository;
    @Autowired CartItemRepository cartItemRepository;
    @Autowired ReviewRepository reviewRepository;
    @Autowired ProductRecommendationRepository productRecommendationRepository;
    @Autowired ProductEmbeddingRepository productEmbeddingRepository;
    @Autowired UserBehaviorLogRepository userBehaviorLogRepository;
    @Autowired MvpJwtService jwt;
    @Autowired ObjectMapper json;

    private User adminUser;
    private User regularUser;
    private String tokenAdmin;
    private String tokenUser;

    @BeforeEach
    void setUp() {
        orderItemRepository.deleteAll();
        cartItemRepository.deleteAll();
        cartRepository.deleteAll();
        reviewRepository.deleteAll();
        productRecommendationRepository.deleteAll();
        productEmbeddingRepository.deleteAll();
        userBehaviorLogRepository.deleteAll();
        productImageRepository.deleteAll();
        productRepository.deleteAll();
        sizeOptionRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        adminUser = createUser("Quản trị viên", "admin-" + UUID.randomUUID() + "@min.test", User.Role.ADMIN);
        regularUser = createUser("Khách hàng", "user-" + UUID.randomUUID() + "@min.test", User.Role.USER);

        tokenAdmin = jwt.issue(adminUser);
        tokenUser = jwt.issue(regularUser);
    }

    private User createUser(String name, String email, User.Role role) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(email);
        u.setRole(role);
        u.setAuthProvider(User.AuthProvider.LOCAL);
        u.setStatus(User.UserStatus.ACTIVE);
        u.setEmailVerifiedAt(LocalDateTime.now());
        return userRepository.saveAndFlush(u);
    }

    private Product createProduct(String name, Double price, Integer stock, Boolean isActive) {
        Product p = new Product();
        p.setName(name);
        p.setPrice(price);
        p.setStock(stock);
        p.setIsActive(isActive);
        return productRepository.saveAndFlush(p);
    }

    @Test
    void publicGetActive_onlyReturnsActiveProducts() throws Exception {
        createProduct("Áo thêu hoa sen", 250000.0, 10, true);
        createProduct("Khăn thêu cổ điển (ngừng bán)", 180000.0, 5, false);

        mvc.perform(get("/api/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Áo thêu hoa sen"))
                .andExpect(jsonPath("$[0].isActive").value(true));
    }

    @Test
    void adminGetProducts_returnsBothActiveAndInactive_sortedByIdDesc() throws Exception {
        Product p1 = createProduct("Sản phẩm 1", 100000.0, 5, true);
        Product p2 = createProduct("Sản phẩm 2", 200000.0, 0, false);

        mvc.perform(get("/api/admin/products")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(p2.getId()))
                .andExpect(jsonPath("$[0].name").value("Sản phẩm 2"))
                .andExpect(jsonPath("$[0].isActive").value(false))
                .andExpect(jsonPath("$[1].id").value(p1.getId()))
                .andExpect(jsonPath("$[1].name").value("Sản phẩm 1"))
                .andExpect(jsonPath("$[1].isActive").value(true));
    }

    @Test
    void authPermissions_adminGetProducts() throws Exception {
        // Anonymous -> 401
        mvc.perform(get("/api/admin/products"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));

        // USER role -> 403
        mvc.perform(get("/api/admin/products")
                        .header("Authorization", "Bearer " + tokenUser))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

        // ADMIN role -> 200
        mvc.perform(get("/api/admin/products")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk());
    }

    @Test
    void authPermissions_createUpdateDelete() throws Exception {
        Product p = createProduct("Sản phẩm ban đầu", 100000.0, 5, true);

        ProductRequest req = new ProductRequest();
        req.setName("Sản phẩm mới");
        req.setPrice(150000.0);

        // Anon POST -> 401
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isUnauthorized());

        // USER POST -> 403
        mvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + tokenUser)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isForbidden());

        // Anon PUT -> 401
        mvc.perform(put("/api/products/" + p.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isUnauthorized());

        // USER PUT -> 403
        mvc.perform(put("/api/products/" + p.getId())
                        .header("Authorization", "Bearer " + tokenUser)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isForbidden());

        // Anon DELETE -> 401
        mvc.perform(delete("/api/products/" + p.getId()))
                .andExpect(status().isUnauthorized());

        // USER DELETE -> 403
        mvc.perform(delete("/api/products/" + p.getId())
                        .header("Authorization", "Bearer " + tokenUser))
                .andExpect(status().isForbidden());
    }

    @Test
    void validationFailures_onProductCreate() throws Exception {
        // Blank name
        ProductRequest reqBlankName = new ProductRequest();
        reqBlankName.setName("   ");
        reqBlankName.setPrice(100000.0);
        mvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(reqBlankName)))
                .andExpect(status().isBadRequest());

        // Negative price
        ProductRequest reqNegPrice = new ProductRequest();
        reqNegPrice.setName("Sản phẩm giá âm");
        reqNegPrice.setPrice(-5000.0);
        mvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(reqNegPrice)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PRODUCT_DATA"));

        // Negative stock
        ProductRequest reqNegStock = new ProductRequest();
        reqNegStock.setName("Sản phẩm tồn kho âm");
        reqNegStock.setPrice(50000.0);
        reqNegStock.setStock(-2);
        mvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(reqNegStock)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PRODUCT_DATA"));

        // Invalid discount > 100
        ProductRequest reqBadDiscount = new ProductRequest();
        reqBadDiscount.setName("Sản phẩm giảm giá sai");
        reqBadDiscount.setPrice(50000.0);
        reqBadDiscount.setDiscountPercent(120.0);
        mvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(reqBadDiscount)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PRODUCT_DATA"));

        // Non-existent category
        ProductRequest reqBadCat = new ProductRequest();
        reqBadCat.setName("Sản phẩm danh mục sai");
        reqBadCat.setPrice(50000.0);
        reqBadCat.setCategoryId(999999L);
        mvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(reqBadCat)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CATEGORY_NOT_FOUND"));

        // Non-existent sizeOption
        ProductRequest reqBadSize = new ProductRequest();
        reqBadSize.setName("Sản phẩm size sai");
        reqBadSize.setPrice(50000.0);
        reqBadSize.setSizeOptionId(999999L);
        mvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(reqBadSize)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SIZE_OPTION_NOT_FOUND"));
    }

    @Test
    void createProduct_success() throws Exception {
        Category cat = new Category();
        cat.setName("Áo dài thêu");
        cat = categoryRepository.saveAndFlush(cat);

        ProductRequest req = new ProductRequest();
        req.setName("Áo dài hoa mai");
        req.setDescription("Mô tả áo dài thêu thủ công");
        req.setMainImage("https://example.com/main.jpg");
        req.setSubImages(List.of("https://example.com/sub1.jpg", "https://example.com/sub2.jpg"));
        req.setVideoUrl("https://example.com/demo.mp4");
        req.setPrice(850000.0);
        req.setCategoryId(cat.getId());
        req.setStock(15);
        req.setTrongLuongRieng(350);
        req.setCompletionTime("3-5 ngày");
        req.setCustomerNote("Có thể may đo riêng");
        req.setAdminNote("Ưu tiên thợ bậc 4");
        req.setDiscountPercent(10.0);
        req.setEnableDiscount(true);
        req.setIsNew(true);
        req.setIsActive(true);

        mvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.name").value("Áo dài hoa mai"))
                .andExpect(jsonPath("$.categoryName").value("Áo dài thêu"))
                .andExpect(jsonPath("$.subImages.length()").value(2))
                .andExpect(jsonPath("$.price").value(850000.0))
                .andExpect(jsonPath("$.stock").value(15))
                .andExpect(jsonPath("$.discountPercent").value(10.0))
                .andExpect(jsonPath("$.isActive").value(true));

        Product saved = productRepository.findAll().get(0);
        assertThat(productImageRepository.findByProductId(saved.getId())).hasSize(2);
    }

    @Test
    void updateProduct_success_andPreservesSizeOption() throws Exception {
        SizeOption sizeOpt = new SizeOption();
        sizeOpt.setName("Size M chuẩn");
        sizeOpt.setProductType("AO_DAI");
        Category category = new Category();
        category.setName("Áo dài");
        category.setProductType("AO_DAI");
        category = categoryRepository.saveAndFlush(category);
        sizeOpt.setCategory(category);
        sizeOpt = sizeOptionRepository.saveAndFlush(sizeOpt);

        Product p = new Product();
        p.setName("Tên cũ");
        p.setPrice(100000.0);
        p.setStock(5);
        p.setIsActive(true);
        p.setCategory(category);
        p.setSizeOption(sizeOpt);
        p = productRepository.saveAndFlush(p);

        ProductRequest updateReq = new ProductRequest();
        updateReq.setName("Tên mới sau sửa");
        updateReq.setPrice(120000.0);
        updateReq.setStock(8);
        updateReq.setIsActive(false);
        updateReq.setCategoryId(category.getId());
        updateReq.setSizeOptionId(sizeOpt.getId());

        mvc.perform(put("/api/products/" + p.getId())
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Tên mới sau sửa"))
                .andExpect(jsonPath("$.price").value(120000.0))
                .andExpect(jsonPath("$.stock").value(8))
                .andExpect(jsonPath("$.isActive").value(false))
                .andExpect(jsonPath("$.sizeOptionId").value(sizeOpt.getId()))
                .andExpect(jsonPath("$.sizeOptionName").value("Size M chuẩn"));
    }

    @Test
    void deleteProduct_success_whenUnused() throws Exception {
        Product p = createProduct("Sản phẩm tạm", 50000.0, 1, true);

        mvc.perform(delete("/api/products/" + p.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNoContent());

        assertThat(productRepository.existsById(p.getId())).isFalse();
    }

    @Test
    void deleteProduct_fails_whenNonExistent() throws Exception {
        mvc.perform(delete("/api/products/999999")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PRODUCT_NOT_FOUND"));
    }

    @Test
    void deleteProduct_fails_whenReferencedInOrderItem() throws Exception {
        Product p = createProduct("Sản phẩm trong đơn hàng", 100000.0, 5, true);

        OrderItem item = new OrderItem();
        item.setProduct(p);
        item.setQuantity(2);
        item.setPrice(100000.0);
        orderItemRepository.saveAndFlush(item);

        mvc.perform(delete("/api/products/" + p.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_IN_USE"))
                .andExpect(jsonPath("$.message").value("Không thể xóa sản phẩm đang được sử dụng. Vui lòng chuyển sản phẩm sang trạng thái Ngừng bán."));

        assertThat(productRepository.existsById(p.getId())).isTrue();
    }

    @Test
    void deleteProduct_fails_whenReferencedInCartItem() throws Exception {
        Product p = createProduct("Sản phẩm trong giỏ hàng", 100000.0, 5, true);

        Cart cart = new Cart();
        cart.setUser(regularUser);
        cart = cartRepository.saveAndFlush(cart);

        CartItem item = new CartItem();
        item.setCart(cart);
        item.setProduct(p);
        item.setQuantity(1);
        cartItemRepository.saveAndFlush(item);

        mvc.perform(delete("/api/products/" + p.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_IN_USE"));
    }

    @Test
    void deleteProduct_fails_whenReferencedInReview() throws Exception {
        Product p = createProduct("Sản phẩm có đánh giá", 100000.0, 5, true);

        Review review = new Review();
        review.setUser(regularUser);
        review.setProduct(p);
        review.setRating(5);
        review.setContent("Sản phẩm rất đẹp!");
        reviewRepository.saveAndFlush(review);

        mvc.perform(delete("/api/products/" + p.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_IN_USE"));
    }

    @Test
    void deleteProduct_fails_whenReferencedInRecommendations() throws Exception {
        Product p1 = createProduct("Sản phẩm A", 100000.0, 5, true);
        Product p2 = createProduct("Sản phẩm B", 120000.0, 5, true);

        ProductRecommendation rec = new ProductRecommendation();
        rec.setProduct(p1);
        rec.setRecommendedProduct(p2);
        rec.setScore(0.95);
        productRecommendationRepository.saveAndFlush(rec);

        // Deleting p1 fails
        mvc.perform(delete("/api/products/" + p1.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_IN_USE"));

        // Deleting p2 (recommended) also fails
        mvc.perform(delete("/api/products/" + p2.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_IN_USE"));
    }

    @Test
    void deleteProduct_fails_whenReferencedInEmbedding() throws Exception {
        Product p = createProduct("Sản phẩm có vector embedding", 150000.0, 3, true);

        ProductEmbedding emb = new ProductEmbedding();
        emb.setProduct(p);
        emb.setEmbedding("[0.012, -0.045, 0.123]");
        emb.setModelName("text-embedding-3-small");
        productEmbeddingRepository.saveAndFlush(emb);

        mvc.perform(delete("/api/products/" + p.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_IN_USE"))
                .andExpect(jsonPath("$.message").value("Không thể xóa sản phẩm đang được sử dụng. Vui lòng chuyển sản phẩm sang trạng thái Ngừng bán."));

        assertThat(productRepository.existsById(p.getId())).isTrue();
    }

    @Test
    void deleteProduct_fails_whenReferencedInUserBehaviorLog() throws Exception {
        Product p = createProduct("Sản phẩm có lịch sử xem", 150000.0, 3, true);

        UserBehaviorLog log = new UserBehaviorLog();
        log.setProduct(p);
        log.setUser(regularUser);
        log.setActionType(UserBehaviorLog.ActionType.VIEW);
        userBehaviorLogRepository.saveAndFlush(log);

        mvc.perform(delete("/api/products/" + p.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_IN_USE"))
                .andExpect(jsonPath("$.message").value("Không thể xóa sản phẩm đang được sử dụng. Vui lòng chuyển sản phẩm sang trạng thái Ngừng bán."));

        assertThat(productRepository.existsById(p.getId())).isTrue();
    }

    @Test
    void productImageUpload_requiresAdmin_andReturnsPublicUrl() throws Exception {
        byte[] png = new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
        MockMultipartFile image = new MockMultipartFile("files", "../../unsafe-name.png", "image/png", png);

        mvc.perform(multipart("/api/admin/product-images").file(image))
                .andExpect(status().isUnauthorized());

        mvc.perform(multipart("/api/admin/product-images").file(image)
                        .header("Authorization", "Bearer " + tokenUser))
                .andExpect(status().isForbidden());

        String response = mvc.perform(multipart("/api/admin/product-images").file(image)
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.urls.length()").value(1))
                .andExpect(jsonPath("$.urls[0]").value(org.hamcrest.Matchers.matchesPattern(
                        "/api/product-images/[0-9a-f-]{36}\\.png")))
                .andReturn().getResponse().getContentAsString();

        String url = json.readTree(response).get("urls").get(0).asText();
        mvc.perform(get(url))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().contentType("image/png"));
    }

    @Test
    void productImageUpload_rejectsInvalidImageContent() throws Exception {
        MockMultipartFile executable = new MockMultipartFile(
                "files", "payload.png", "image/png", "not-an-image".getBytes(java.nio.charset.StandardCharsets.UTF_8));

        mvc.perform(multipart("/api/admin/product-images").file(executable)
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_IMAGE"));
    }
}
