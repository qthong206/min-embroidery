package com.minembroidery.shop.review;

import com.google.firebase.FirebaseApp;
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

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:review-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class ReviewIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender verificationEmailSender;
    @MockitoBean GhtkService ghtkService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired ProductRepository products;
    @Autowired OrderRepository orders;
    @Autowired OrderItemRepository orderItems;
    @Autowired ReviewRepository reviews;
    @Autowired ReviewImageRepository reviewImages;
    @Autowired MvpJwtService jwt;

    private User userA;
    private User userB;
    private Product product;
    private String tokenA;
    private String tokenB;

    @BeforeEach
    void setUp() {
        reviewImages.deleteAll();
        reviews.deleteAll();
        orderItems.deleteAll();
        orders.deleteAll();
        products.deleteAll();
        users.deleteAll();

        userA = user("Reviewer A");
        userB = user("Reviewer B");
        product = product("Khăn thêu hoa sen");
        tokenA = jwt.issue(userA);
        tokenB = jwt.issue(userB);
    }

    @Test
    void completedPurchaseCanCreateReviewAndResponseNeverLeaksSensitiveUserData() throws Exception {
        completedPurchase(userA, product);

        mvc.perform(post("/api/reviews/product/{id}", product.getId())
                        .header("Authorization", bearer(tokenA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":5,\"comment\":\"  Sản phẩm rất đẹp  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.productId").value(product.getId()))
                .andExpect(jsonPath("$.rating").value(5))
                .andExpect(jsonPath("$.comment").value("Sản phẩm rất đẹp"))
                .andExpect(jsonPath("$.reviewerName").value("Reviewer A"))
                .andExpect(jsonPath("$.email").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.tokenVersion").doesNotExist());
    }

    @Test
    void adminWhoOwnsCompletedOrderCanReviewButOtherAccountsCannot() throws Exception {
        userA.setRole(User.Role.ADMIN);
        users.saveAndFlush(userA);
        tokenA = jwt.issue(userA);
        completedPurchase(userA, product);

        mvc.perform(get("/api/reviews/eligibility/{id}", product.getId())
                        .header("Authorization", bearer(tokenA)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(true))
                .andExpect(jsonPath("$.review").value(org.hamcrest.Matchers.nullValue()));

        mvc.perform(get("/api/reviews/eligibility/{id}", product.getId())
                        .header("Authorization", bearer(tokenB)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(false));

        String reviewId = mvc.perform(post("/api/reviews/product/{id}", product.getId())
                        .header("Authorization", bearer(tokenA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":5,\"comment\":\"Đẹp\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.productId").value(product.getId()))
                .andReturn().getResponse().getContentAsString();
        Long id = new com.fasterxml.jackson.databind.ObjectMapper().readTree(reviewId).get("id").asLong();

        mvc.perform(get("/api/reviews/eligibility/{id}", product.getId())
                        .header("Authorization", bearer(tokenA)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.review.id").value(id));

        mvc.perform(put("/api/reviews/{id}", id)
                        .header("Authorization", bearer(tokenB))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":1}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void anonymousCreateIsRejected() throws Exception {
        mvc.perform(post("/api/reviews/product/{id}", product.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":5,\"comment\":\"Đẹp\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void productNotPurchasedIsRejected() throws Exception {
        mvc.perform(post("/api/reviews/product/{id}", product.getId())
                        .header("Authorization", bearer(tokenA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":4,\"comment\":\"Đẹp\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("REVIEW_NOT_ELIGIBLE"));
    }

    @Test
    void pendingOrderIsNotEligible() throws Exception {
        purchase(userA, product, "PENDING");
        mvc.perform(post("/api/reviews/product/{id}", product.getId())
                        .header("Authorization", bearer(tokenA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":4}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void anotherUsersCompletedOrderDoesNotGrantEligibility() throws Exception {
        completedPurchase(userB, product);
        mvc.perform(post("/api/reviews/product/{id}", product.getId())
                        .header("Authorization", bearer(tokenA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":4}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void duplicateUserProductReviewIsRejected() throws Exception {
        completedPurchase(userA, product);
        review(userA, product, 5, "Lần đầu");
        mvc.perform(post("/api/reviews/product/{id}", product.getId())
                        .header("Authorization", bearer(tokenA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":4,\"comment\":\"Lần hai\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REVIEW_ALREADY_EXISTS"));
        assertThat(reviews.count()).isEqualTo(1);
    }

    @Test
    void ratingOutsideOneToFiveIsRejected() throws Exception {
        completedPurchase(userA, product);
        for (int invalid : List.of(0, 6)) {
            mvc.perform(post("/api/reviews/product/{id}", product.getId())
                            .header("Authorization", bearer(tokenA))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"rating\":" + invalid + "}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
    }

    @Test
    void rawHtmlCommentIsRejected() throws Exception {
        completedPurchase(userA, product);
        mvc.perform(post("/api/reviews/product/{id}", product.getId())
                        .header("Authorization", bearer(tokenA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":5,\"comment\":\"<img src=x onerror=alert(1)>\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("REVIEW_CONTENT_INVALID"));
    }

    @Test
    void ownerCanUpdateWithoutCreatingDuplicate() throws Exception {
        Review review = review(userA, product, 3, "Ổn");
        mvc.perform(put("/api/reviews/{id}", review.getId())
                        .header("Authorization", bearer(tokenA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":5,\"comment\":\"Rất đẹp\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rating").value(5))
                .andExpect(jsonPath("$.comment").value("Rất đẹp"));
        assertThat(reviews.count()).isEqualTo(1);
    }

    @Test
    void otherUserCannotUpdateReview() throws Exception {
        Review review = review(userB, product, 3, "Ổn");
        mvc.perform(put("/api/reviews/{id}", review.getId())
                        .header("Authorization", bearer(tokenA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":5}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("REVIEW_NOT_FOUND"));
    }

    @Test
    void ownerCanDeleteReview() throws Exception {
        Review review = review(userA, product, 4, "Đẹp");
        mvc.perform(delete("/api/reviews/{id}", review.getId())
                        .header("Authorization", bearer(tokenA)))
                .andExpect(status().isNoContent());
        assertThat(reviews.count()).isZero();
    }

    @Test
    void otherUserCannotDeleteReview() throws Exception {
        Review review = review(userB, product, 4, "Đẹp");
        mvc.perform(delete("/api/reviews/{id}", review.getId())
                        .header("Authorization", bearer(tokenA)))
                .andExpect(status().isNotFound());
        assertThat(reviews.count()).isEqualTo(1);
    }

    @Test
    void publicProductListAndSummaryAreAccurate() throws Exception {
        review(userA, product, 5, "Xuất sắc");
        review(userB, product, 3, "Ổn");

        mvc.perform(get("/api/reviews/product/{id}", product.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].reviewerName").exists());
        mvc.perform(get("/api/reviews/product/{id}/summary", product.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageRating").value(4.0))
                .andExpect(jsonPath("$.reviewCount").value(2))
                .andExpect(jsonPath("$.breakdown.5").value(1))
                .andExpect(jsonPath("$.breakdown.3").value(1));
    }

    @Test
    void noReviewSummaryReturnsZeroWithoutInventingAverage() throws Exception {
        mvc.perform(get("/api/reviews/product/{id}/summary", product.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageRating").value(0.0))
                .andExpect(jsonPath("$.reviewCount").value(0));
    }

    @Test
    void eligibilityAndMineAreScopedToCurrentUser() throws Exception {
        completedPurchase(userA, product);
        Review own = review(userA, product, 5, "Đẹp");
        mvc.perform(get("/api/reviews/eligibility/{id}", product.getId())
                        .header("Authorization", bearer(tokenA)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(true))
                .andExpect(jsonPath("$.review.id").value(own.getId()));
        mvc.perform(get("/api/reviews/me").header("Authorization", bearer(tokenB)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void eligibilityRequiresCurrentUsersCompletedPurchase() throws Exception {
        mvc.perform(get("/api/reviews/eligibility/{id}", product.getId())
                        .header("Authorization", bearer(tokenA)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(false));

        purchase(userA, product, "PROCESSING");
        mvc.perform(get("/api/reviews/eligibility/{id}", product.getId())
                        .header("Authorization", bearer(tokenA)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(false));

        completedPurchase(userB, product);
        mvc.perform(get("/api/reviews/eligibility/{id}", product.getId())
                        .header("Authorization", bearer(tokenA)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(false));

        completedPurchase(userA, product);
        mvc.perform(get("/api/reviews/eligibility/{id}", product.getId())
                        .header("Authorization", bearer(tokenA)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(true));
    }

    private User user(String name) {
        User user = new User();
        user.setFullName(name);
        user.setEmail(UUID.randomUUID() + "@example.test");
        user.setPasswordHash("{noop}not-exposed");
        user.setRole(User.Role.USER);
        user.setStatus(User.UserStatus.ACTIVE);
        user.setAuthProvider(User.AuthProvider.LOCAL);
        user.setEmailVerifiedAt(LocalDateTime.now());
        return users.saveAndFlush(user);
    }

    private Product product(String name) {
        Product product = new Product();
        product.setName(name);
        product.setPrice(100_000D);
        product.setStock(10);
        product.setIsActive(true);
        return products.saveAndFlush(product);
    }

    private void completedPurchase(User user, Product product) {
        purchase(user, product, "COMPLETED");
    }

    private void purchase(User user, Product product, String status) {
        Order order = new Order();
        order.setUser(user);
        order.setStatus(status);
        order.setPaymentMethod("COD");
        order.setPaymentStatus(Order.PaymentStatus.UNCONFIRMED);
        order.setTotalAmount(100_000D);
        order = orders.saveAndFlush(order);
        OrderItem item = new OrderItem();
        item.setOrder(order);
        item.setProduct(product);
        item.setQuantity(1);
        item.setPrice(100_000D);
        orderItems.saveAndFlush(item);
    }

    private Review review(User user, Product product, int rating, String comment) {
        Review review = new Review();
        review.setUser(user);
        review.setProduct(product);
        review.setRating(rating);
        review.setContent(comment);
        review.setCreatedAt(LocalDateTime.now());
        review.setUpdatedAt(LocalDateTime.now());
        return reviews.saveAndFlush(review);
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
