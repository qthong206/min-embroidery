package com.minembroidery.shop.recommendation;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.ProductEmbeddingService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:recommendation-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class RecommendationIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired CategoryRepository categories;
    @Autowired ProductRepository products;
    @Autowired OrderRepository orders;
    @Autowired OrderItemRepository orderItems;
    @Autowired ProductEmbeddingRepository storedEmbeddings;
    @Autowired ProductEmbeddingService embeddingService;
    @Autowired UserBehaviorLogRepository behaviorLogs;
    @Autowired MvpJwtService jwt;

    private User user;
    private String token;
    private Category embroidery;
    private Category cards;

    @BeforeEach
    void setUp() {
        behaviorLogs.deleteAll();
        orderItems.deleteAll();
        orders.deleteAll();
        storedEmbeddings.deleteAll();
        products.deleteAll();
        categories.deleteAll();
        users.deleteAll();

        user = new User();
        user.setFullName("Recommendation Tester");
        user.setEmail(UUID.randomUUID() + "@example.test");
        user.setPasswordHash("{noop}not-exposed");
        user.setRole(User.Role.USER);
        user.setStatus(User.UserStatus.ACTIVE);
        user.setAuthProvider(User.AuthProvider.LOCAL);
        user.setEmailVerifiedAt(LocalDateTime.now());
        user = users.saveAndFlush(user);
        token = jwt.issue(user);
        embroidery = category("Tranh thêu");
        cards = category("Thiệp");
    }

    @Test
    void onlyActiveProductsWithStockAreRecommended() throws Exception {
        Product visible = product("Visible", embroidery, true, 3);
        product("Inactive", embroidery, false, 3);
        product("Out of stock", embroidery, true, 0);
        mvc.perform(get("/api/recommendations"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(visible.getId()));
    }

    @Test
    void productDetailExcludesCurrentProductAndPrefersSameCategory() throws Exception {
        Product current = product("Current", embroidery, true, 3);
        Product related = product("Related", embroidery, true, 3);
        product("Different", cards, true, 3);
        mvc.perform(get("/api/products/{id}/recommendations", current.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(related.getId()));
    }

    @Test
    void viewOnlyUserGetsPopularFallbackAndDuplicateViewsAreThrottled() throws Exception {
        Product viewed = product("Viewed embroidery", embroidery, true, 3);
        Product similar = product("Similar embroidery", embroidery, true, 3);
        Product newest = product("Unrelated card", cards, true, 3);
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/recommendations/views/{id}", viewed.getId())
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isNoContent());
        }
        assertThat(behaviorLogs.count()).isEqualTo(1);
        mvc.perform(get("/api/recommendations").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(newest.getId()));
        mvc.perform(get("/api/products/{id}/recommendations", viewed.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(similar.getId()));
    }

    @Test
    void completedPurchaseWithoutUsableEmbeddingFallsBackToPopularity() throws Exception {
        Product bought = product("Bought embroidery", embroidery, true, 3);
        product("Similar embroidery", embroidery, true, 3);
        product("Card", cards, true, 3);
        purchase(user, bought, "COMPLETED", 1);
        mvc.perform(get("/api/recommendations").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(bought.getId()));
    }

    @Test
    void homeApiAppliesPurchaseThresholdWithoutChangingResponseContract() throws Exception {
        Product bought = product("Bought", embroidery, true, 3);
        Product accepted = product("Accepted", embroidery, true, 3);
        Product rejected = product("Rejected", cards, true, 3);
        purchase(user, bought, "COMPLETED", 1);
        storedVector(bought, 1, 0);
        storedVector(accepted, 0.8, 0.6); // normalized cosine = 0.90
        storedVector(rejected, 0.78, Math.sqrt(1 - 0.78 * 0.78)); // 0.89

        mvc.perform(get("/api/recommendations").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].score").doesNotExist())
                .andExpect(jsonPath("$[?(@.id == " + accepted.getId() + ")]").isNotEmpty())
                .andExpect(jsonPath("$[?(@.id == " + rejected.getId() + ")]").isEmpty());
    }

    @Test
    void unfinishedPurchaseDoesNotCreatePurchasePreference() throws Exception {
        Product pending = product("Pending embroidery", embroidery, true, 3);
        Product newest = product("Newest card", cards, true, 3);
        purchase(user, pending, "PENDING", 1);
        mvc.perform(get("/api/recommendations").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(newest.getId()));
    }

    @Test
    void anonymousAndNewUserFallbackToCompletedPurchasePopularity() throws Exception {
        Product popular = product("Popular", embroidery, true, 3);
        product("Newer", cards, true, 3);
        purchase(user, popular, "COMPLETED", 4);
        mvc.perform(get("/api/recommendations"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(popular.getId()));
        User newcomer = users.saveAndFlush(freshUser());
        mvc.perform(get("/api/recommendations").header("Authorization", "Bearer " + jwt.issue(newcomer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(popular.getId()));
    }

    @Test
    void rankingIsDeterministicWithNoHistoryAndRespectsLimit() throws Exception {
        product("Older", embroidery, true, 3);
        Product newest = product("Newer", cards, true, 3);
        for (int i = 0; i < 2; i++) {
            mvc.perform(get("/api/recommendations").param("limit", "1"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.length()").value(1))
                    .andExpect(jsonPath("$[0].id").value(newest.getId()));
        }
    }

    @Test
    void anonymousViewCannotWriteBehavior() throws Exception {
        Product product = product("Protected view", embroidery, true, 3);
        mvc.perform(post("/api/recommendations/views/{id}", product.getId()))
                .andExpect(status().isUnauthorized());
        assertThat(behaviorLogs.count()).isZero();
    }

    @Test
    void missingOrInactiveProductIsRejectedAndDoesNotLogView() throws Exception {
        Product inactive = product("Inactive", embroidery, false, 3);
        mvc.perform(get("/api/products/{id}/recommendations", 999999L))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PRODUCT_NOT_FOUND"));
        mvc.perform(post("/api/recommendations/views/{id}", inactive.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());
        assertThat(behaviorLogs.count()).isZero();
    }

    @Test
    void responseContainsProductsButNoInternalScoresOrSecurityFields() throws Exception {
        product("Safe result", embroidery, true, 3);
        mvc.perform(get("/api/recommendations"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Safe result"))
                .andExpect(jsonPath("$[0].score").doesNotExist())
                .andExpect(jsonPath("$[0].email").doesNotExist())
                .andExpect(jsonPath("$[0].tokenVersion").doesNotExist());
    }

    private Category category(String name) {
        Category category = new Category();
        category.setName(name);
        return categories.saveAndFlush(category);
    }

    private Product product(String name, Category category, boolean active, int stock) {
        Product product = new Product();
        product.setName(name);
        product.setCategory(category);
        product.setPrice(100_000D);
        product.setStock(stock);
        product.setIsActive(active);
        return products.saveAndFlush(product);
    }

    private User freshUser() {
        User result = new User();
        result.setFullName("New Customer");
        result.setEmail(UUID.randomUUID() + "@example.test");
        result.setPasswordHash("{noop}not-exposed");
        result.setRole(User.Role.USER);
        result.setStatus(User.UserStatus.ACTIVE);
        result.setAuthProvider(User.AuthProvider.LOCAL);
        result.setEmailVerifiedAt(LocalDateTime.now());
        return result;
    }

    private void purchase(User buyer, Product product, String status, int quantity) {
        Order order = new Order();
        order.setUser(buyer);
        order.setStatus(status);
        order.setPaymentMethod("COD");
        order.setPaymentStatus(Order.PaymentStatus.UNCONFIRMED);
        order.setTotalAmount(100_000D * quantity);
        order = orders.saveAndFlush(order);
        OrderItem item = new OrderItem();
        item.setOrder(order);
        item.setProduct(product);
        item.setQuantity(quantity);
        item.setPrice(100_000D);
        orderItems.saveAndFlush(item);
    }

    private void storedVector(Product product, double first, double second) {
        ProductEmbedding stored = new ProductEmbedding();
        stored.setProduct(product);
        stored.setEmbedding("[" + first + "," + second + "]");
        stored.setModelName("gemini-embedding-001");
        stored.setEmbeddingVersion("v1");
        stored.setContentHash(embeddingService.contentHash(product));
        stored.setEmbeddingDimension(2);
        storedEmbeddings.saveAndFlush(stored);
    }
}
