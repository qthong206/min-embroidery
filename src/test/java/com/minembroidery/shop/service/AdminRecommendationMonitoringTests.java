package com.minembroidery.shop.service;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.config.RecommendationProperties;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.MvpJwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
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
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:recommendation-monitor-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AdminRecommendationMonitoringTests {
    private static final String URL = "/api/admin/ai/recommendations/overview";
    @MockitoBean FirebaseApp firebase;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtk;
    @MockitoBean EmbeddingProvider provider;
    @Autowired AdminRecommendationMonitoringService service;
    @Autowired ProductEmbeddingService validator;
    @Autowired RecommendationProperties properties;
    @Autowired UserBehaviorLogRepository behaviors;
    @Autowired ProductEmbeddingRepository embeddings;
    @Autowired ProductRepository products;
    @Autowired CategoryRepository categories;
    @Autowired UserRepository users;
    @Autowired OrderRepository orders;
    @Autowired MockMvc mvc;
    @Autowired MvpJwtService jwt;

    @BeforeEach void clean() {
        orders.deleteAll(); behaviors.deleteAll(); embeddings.deleteAll(); products.deleteAll(); categories.deleteAll(); users.deleteAll();
    }

    @Test void endpointRequiresAdminAndDefaultsAreSafe() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        mvc.perform(get(URL).header("Authorization", token(user(User.Role.USER))))
                .andExpect(status().isForbidden());
        mvc.perform(get(URL).header("Authorization", token(user(User.Role.ADMIN))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.days").value(30))
                .andExpect(jsonPath("$.top").value(10)).andExpect(jsonPath("$.period.views").value(0))
                .andExpect(jsonPath("$.allTime.distinctUsers").value(0))
                .andExpect(jsonPath("$.completedOrders.period").value(0))
                .andExpect(jsonPath("$.completedOrders.allTime").value(0))
                .andExpect(jsonPath("$.embeddings.activeProducts").value(0))
                .andExpect(jsonPath("$.topViewedProducts").isEmpty())
                .andExpect(jsonPath("$.config.model").value(properties.model()))
                .andExpect(jsonPath("$.config.alpha").value(properties.alpha()))
                .andExpect(jsonPath("$.config.apiKey").doesNotExist())
                .andExpect(jsonPath("$.config.secret").doesNotExist())
                .andExpect(jsonPath("$.config.url").doesNotExist())
                .andExpect(jsonPath("$.config.dimension").doesNotExist())
                .andExpect(jsonPath("$.config.k").doesNotExist());
        verifyNoInteractions(provider, mail, ghtk);
    }

    @ParameterizedTest @ValueSource(strings = {"0", "366", "-1", "abc", "2147483648"})
    void invalidDaysReturnStable400(String days) throws Exception {
        mvc.perform(get(URL).param("days", days).header("Authorization", token(user(User.Role.ADMIN))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @ParameterizedTest @ValueSource(strings = {"0", "51", "-1", "abc"})
    void invalidTopReturnsStable400(String top) throws Exception {
        mvc.perform(get(URL).param("top", top).header("Authorization", token(user(User.Role.ADMIN))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test void validBoundsAreAccepted() throws Exception {
        String token = token(user(User.Role.ADMIN));
        mvc.perform(get(URL).param("days", "1").param("top", "1").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.days").value(1));
        mvc.perform(get(URL).param("days", "365").param("top", "50").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.top").value(50));
    }

    @Test void aggregatesRespectBoundariesActionsDistinctUsersAndTopLimit() {
        var until = LocalDateTime.of(2026, 10, 29, 12, 0);
        var from = until.minusDays(7);
        User a = user(User.Role.USER), other = user(User.Role.USER);
        Product first = product("Thiệp", true), second = product("Tranh", true);
        behavior(a, first, UserBehaviorLog.ActionType.VIEW, from); // inclusive
        behavior(a, first, UserBehaviorLog.ActionType.VIEW, until.minusHours(1));
        behavior(null, second, UserBehaviorLog.ActionType.VIEW, until.minusHours(1));
        behavior(a, second, UserBehaviorLog.ActionType.PURCHASE, until.minusDays(1));
        behavior(other, second, UserBehaviorLog.ActionType.SEARCH, until.minusDays(1));
        behavior(other, first, UserBehaviorLog.ActionType.VIEW, from.minusNanos(1000000000));
        behavior(other, first, UserBehaviorLog.ActionType.PURCHASE, until); // exclusive
        var result = service.overviewAt(7, 1, until);
        assertThat(result.period().views()).isEqualTo(3);
        assertThat(result.period().purchases()).isEqualTo(1);
        assertThat(result.period().distinctUsers()).isEqualTo(2); // all action types, no guest sessions
        assertThat(result.allTime().views()).isEqualTo(4);
        assertThat(result.allTime().purchases()).isEqualTo(2);
        assertThat(result.allTime().distinctUsers()).isEqualTo(2);
        assertThat(result.topViewedProducts()).hasSize(1);
        assertThat(result.topViewedProducts().getFirst().id()).isEqualTo(first.getId());
        assertThat(result.topViewedProducts().getFirst().count()).isEqualTo(2);
        assertThat(result.from()).isEqualTo(from);
        verifyNoInteractions(provider);
    }

    @Test void embeddingCountsReuseRuntimeValidityForAllStaleCasesAndIgnoreInactiveProducts() {
        Category category = new Category(); category.setName("  Quà   tặng  "); category = categories.saveAndFlush(category);
        Product valid = product("  Thiệp  hoa  ", true); valid.setDescription("Mẫu thêu e\u0301");
        valid.setCategory(category); valid = products.saveAndFlush(valid); embedding(valid);
        product("Chưa có", true);
        embedding(product("Ẩn", false));
        String[] defects = {"hash", "model", "version", "dimension", "zeroDimension", "json", "zero", "empty", "nullVector", "nonFinite"};
        for (String defect : defects) {
            ProductEmbedding e = embedding(product(defect, true));
            switch (defect) {
                case "hash" -> e.setContentHash("old");
                case "model" -> e.setModelName("old");
                case "version" -> e.setEmbeddingVersion("old");
                case "dimension" -> e.setEmbeddingDimension(3);
                case "zeroDimension" -> e.setEmbeddingDimension(0);
                case "json" -> e.setEmbedding("bad json");
                case "zero" -> e.setEmbedding("[0,0]");
                case "empty" -> e.setEmbedding("[]");
                case "nullVector" -> e.setEmbedding("null");
                case "nonFinite" -> e.setEmbedding("[1e309,1]");
            }
            embeddings.saveAndFlush(e);
        }
        long before = embeddings.count();
        var status = service.overview(30, 10).embeddings();
        assertThat(status.activeProducts()).isEqualTo(12);
        assertThat(status.valid()).isEqualTo(1);
        assertThat(status.stale()).isEqualTo(10);
        assertThat(status.missing()).isEqualTo(1);
        assertThat(status.valid() + status.stale() + status.missing()).isEqualTo(status.activeProducts());
        assertThat(embeddings.count()).isEqualTo(before);
        verifyNoInteractions(provider);
    }

    @Test void embeddingScanCrossesMultipleBoundedBatchesWithoutMissingProducts() {
        for (int i = 0; i < 205; i++) product("Sản phẩm " + i, true);
        var result = service.overview(30, 10);
        assertThat(result.embeddings().activeProducts()).isEqualTo(205);
        assertThat(result.embeddings().missing()).isEqualTo(205);
        assertThat(result.embeddings().valid()).isZero();
        assertThat(result.embeddings().stale()).isZero();
        assertThat(result.topViewedProducts()).isEmpty();
        verifyNoInteractions(provider);
    }

    @Test void completedOrdersUseCompletionTimeAndStayIndependentOfPurchaseBehavior() {
        var until = LocalDateTime.of(2026, 11, 4, 10, 0);
        var from = until.minusDays(7);
        User customer = user(User.Role.USER);
        completedOrder(customer, "COMPLETED", from, from.minusDays(20));
        completedOrder(customer, "COMPLETED", until.minusHours(1), from.minusDays(10));
        completedOrder(customer, "COMPLETED", from.minusSeconds(1), from.minusDays(1));
        completedOrder(customer, "COMPLETED", until, from);
        completedOrder(customer, "COMPLETED", null, from);
        completedOrder(customer, "PENDING", until.minusHours(1), from);
        completedOrder(customer, "CANCELLED", until.minusHours(1), from);
        var result = service.overviewAt(7, 10, until);
        assertThat(result.completedOrders().period()).isEqualTo(2);
        assertThat(result.completedOrders().allTime()).isEqualTo(5);
        assertThat(result.period().purchases()).isZero();
        assertThat(result.allTime().purchases()).isZero();
        assertThat(orders.count()).isEqualTo(7);
        verifyNoInteractions(provider, mail, ghtk);
    }

    private void completedOrder(User customer, String status, LocalDateTime completed, LocalDateTime created) {
        Order order = new Order(); order.setUser(customer); order.setStatus(status);
        order.setCreatedAt(created); order.setCompletedAt(completed);
        orders.saveAndFlush(order);
    }

    private Product product(String name, boolean active) {
        Product p = new Product(); p.setName(name); p.setIsActive(active); p.setStock(0);
        return products.saveAndFlush(p);
    }
    private ProductEmbedding embedding(Product p) {
        p = products.findByIdWithCategory(p.getId()).orElseThrow();
        ProductEmbedding e = new ProductEmbedding(); e.setProduct(p); e.setEmbedding("[1,0.5]");
        e.setContentHash(validator.contentHash(p)); e.setModelName(properties.model());
        e.setEmbeddingVersion(properties.version()); e.setEmbeddingDimension(2);
        return embeddings.saveAndFlush(e);
    }
    private User user(User.Role role) {
        User u = new User(); u.setFullName("Tester"); u.setEmail(UUID.randomUUID()+"@example.test");
        u.setRole(role); u.setAuthProvider(User.AuthProvider.LOCAL); u.setStatus(User.UserStatus.ACTIVE);
        return users.saveAndFlush(u);
    }
    private String token(User u) { return "Bearer " + jwt.issue(u); }
    private void behavior(User u, Product p, UserBehaviorLog.ActionType action, LocalDateTime date) {
        UserBehaviorLog b = new UserBehaviorLog(); b.setUser(u); b.setProduct(p); b.setActionType(action);
        b.setCreatedAt(date); behaviors.saveAndFlush(b);
    }
}
