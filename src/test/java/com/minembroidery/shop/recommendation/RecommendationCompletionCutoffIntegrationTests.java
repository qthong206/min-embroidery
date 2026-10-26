package com.minembroidery.shop.recommendation;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.Order;
import com.minembroidery.shop.entity.OrderItem;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.repository.OrderRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.PopularityService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:completion-cutoff-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
class RecommendationCompletionCutoffIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;

    @Autowired UserRepository users;
    @Autowired ProductRepository products;
    @Autowired OrderRepository orders;
    @Autowired OrderItemRepository orderItems;
    @Autowired PopularityService popularity;

    @Test
    void strictQueriesExcludeFutureCompletionAndLegacyNullWhileRuntimeQueriesStayUnchanged() {
        LocalDateTime cutoff = LocalDateTime.of(2026, 7, 1, 12, 0);
        User user = new User();
        user.setFullName("Temporal tester");
        user.setEmail(UUID.randomUUID() + "@example.test");
        user.setRole(User.Role.USER);
        user.setStatus(User.UserStatus.ACTIVE);
        user.setAuthProvider(User.AuthProvider.LOCAL);
        user = users.saveAndFlush(user);

        Product prior = product("Prior completion");
        Product future = product("Future completion");
        Product legacy = product("Unknown completion");
        Product targetAtCutoff = product("Target at cutoff");
        purchase(user, prior, cutoff.minusDays(2), cutoff.minusDays(1));
        purchase(user, future, cutoff.minusDays(2), cutoff.plusDays(1));
        purchase(user, legacy, cutoff.minusDays(2), null);
        purchase(user, targetAtCutoff, cutoff.minusDays(2), cutoff);

        assertThat(orderItems.temporalCompletedPurchaseEventsBefore(user.getId(), cutoff))
                .extracting(row -> ((Product) row[0]).getId()).containsExactly(prior.getId());
        assertThat(orderItems.temporalCompletedPurchaseCountsBefore(cutoff))
                .extracting(row -> (Long) row[0]).containsExactly(prior.getId());
        assertThat(orderItems.temporalCompletedPurchasesByUserBefore(user.getId(), cutoff))
                .extracting(row -> (Long) row[0]).containsExactly(prior.getId());

        assertThat(popularity.normalizedTemporal(List.of(prior, future, legacy, targetAtCutoff), cutoff))
                .containsEntry(prior.getId(), 1.0)
                .containsEntry(future.getId(), 0.0)
                .containsEntry(legacy.getId(), 0.0)
                .containsEntry(targetAtCutoff.getId(), 0.0);
        assertThat(orderItems.temporalCompletedPurchaseEventsBefore(user.getId(), cutoff.plusDays(1)))
                .extracting(row -> ((Product) row[0]).getId())
                .containsExactly(targetAtCutoff.getId(), prior.getId());
        assertThat(orderItems.allCompletedPurchaseEventsForTemporalEvaluation())
                .anySatisfy(row -> {
                    assertThat(row[1]).isEqualTo(legacy.getId());
                    assertThat(row[2]).isNull();
                });

        // Runtime keeps the original created_at semantics, including legacy completed rows.
        assertThat(orderItems.completedPurchaseCountsBefore(cutoff))
                .extracting(row -> (Long) row[0])
                .containsExactlyInAnyOrder(prior.getId(), future.getId(), legacy.getId(), targetAtCutoff.getId());
    }

    private Product product(String name) {
        Product product = new Product();
        product.setName(name);
        product.setPrice(100_000D);
        product.setStock(5);
        product.setIsActive(true);
        return products.saveAndFlush(product);
    }

    private void purchase(User user, Product product, LocalDateTime createdAt, LocalDateTime completedAt) {
        Order order = new Order();
        order.setUser(user);
        order.setStatus("COMPLETED");
        order.setPaymentMethod("COD");
        order.setPaymentStatus(Order.PaymentStatus.PAID);
        order.setCreatedAt(createdAt);
        order.setCompletedAt(completedAt);
        order.setTotalAmount(100_000D);
        order = orders.saveAndFlush(order);
        OrderItem item = new OrderItem();
        item.setOrder(order);
        item.setProduct(product);
        item.setQuantity(1);
        item.setPrice(100_000D);
        orderItems.saveAndFlush(item);
    }
}
