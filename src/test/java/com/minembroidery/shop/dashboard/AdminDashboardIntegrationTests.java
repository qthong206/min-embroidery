package com.minembroidery.shop.dashboard;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.Expense;
import com.minembroidery.shop.entity.Order;
import com.minembroidery.shop.entity.OrderItem;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.ExpenseRepository;
import com.minembroidery.shop.repository.OrderRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.CartService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:dashboard-admin-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AdminDashboardIntegrationTests {

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;
    @MockitoBean CartService cartService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired OrderRepository orderRepository;
    @Autowired ExpenseRepository expenseRepository;
    @Autowired ProductRepository productRepository;
    @Autowired PasswordEncoder passwords;
    @Autowired MvpJwtService jwt;

    private User adminUser;
    private User regularUser;
    private String tokenAdmin;
    private String tokenUser;

    private static final String DEFAULT_PASSWORD = "Password123!";

    @BeforeEach
    void setUp() {
        orderRepository.deleteAll();
        expenseRepository.deleteAll();
        productRepository.deleteAll();
        userRepository.deleteAll();

        adminUser = createFullUser("Admin Master", "admin-" + UUID.randomUUID() + "@min.test",
                User.Role.ADMIN, LocalDateTime.of(2026, 3, 1, 10, 0));
        regularUser = createFullUser("Nguyễn Văn A", "user-" + UUID.randomUUID() + "@min.test",
                User.Role.USER, LocalDateTime.of(2026, 3, 10, 14, 0));

        tokenAdmin = jwt.issue(adminUser);
        tokenUser = jwt.issue(regularUser);
    }

    private User createFullUser(String name, String email, User.Role role, LocalDateTime createdAt) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(email);
        u.setRole(role);
        u.setAuthProvider(User.AuthProvider.LOCAL);
        u.setStatus(User.UserStatus.ACTIVE);
        u.setPasswordHash(passwords.encode(DEFAULT_PASSWORD));
        u.setTokenVersion(0L);
        u.setEmailVerifiedAt(LocalDateTime.now(ZoneOffset.UTC));
        u.setCreatedAt(createdAt);
        u.setUpdatedAt(createdAt);
        return userRepository.saveAndFlush(u);
    }

    private Product createProduct(String name, Double price) {
        Product p = new Product();
        p.setName(name);
        p.setPrice(price);
        p.setIsActive(true);
        return productRepository.saveAndFlush(p);
    }

    private Order createOrder(String status, Double totalAmount, LocalDateTime createdAt) {
        Order o = new Order();
        o.setStatus(status);
        o.setTotalAmount(totalAmount);
        o.setCreatedAt(createdAt);
        o.setItems(new ArrayList<>());
        return orderRepository.saveAndFlush(o);
    }

    private Order createOrderWithItem(String status, Double totalAmount, LocalDateTime createdAt, Product product, int quantity, double price) {
        Order o = new Order();
        o.setStatus(status);
        o.setTotalAmount(totalAmount);
        o.setCreatedAt(createdAt);

        OrderItem item = new OrderItem();
        item.setOrder(o);
        item.setProduct(product);
        item.setQuantity(quantity);
        item.setPrice(price);

        o.setItems(new ArrayList<>());
        o.getItems().add(item);
        return orderRepository.saveAndFlush(o);
    }

    private Expense createExpense(String name, Double amount, LocalDate date) {
        Expense e = new Expense();
        e.setName(name);
        e.setAmount(amount);
        e.setDate(date);
        return expenseRepository.saveAndFlush(e);
    }

    // ==================================================
    // 1. ACCESS CONTROL
    // ==================================================

    @Test
    void accessControl_admin200_user403_anon401() throws Exception {
        mvc.perform(get("/api/admin/dashboard?from=2026-03-01&to=2026-03-31")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.from", is("2026-03-01")))
                .andExpect(jsonPath("$.to", is("2026-03-31")));

        mvc.perform(get("/api/admin/dashboard?from=2026-03-01&to=2026-03-31")
                        .header("Authorization", "Bearer " + tokenUser))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code", is("ACCESS_DENIED")));

        mvc.perform(get("/api/admin/dashboard?from=2026-03-01&to=2026-03-31"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code", is("UNAUTHENTICATED")));
    }

    // ==================================================
    // 2. EMPTY DATABASE
    // ==================================================

    @Test
    void emptyDatabase_returnsZeroMetrics() throws Exception {
        // Only admin user exists, no regular users created in this range
        userRepository.deleteAll();
        adminUser = createFullUser("Admin Master", "admin2@min.test", User.Role.ADMIN, LocalDateTime.of(2026, 1, 1, 0, 0));
        tokenAdmin = jwt.issue(adminUser);

        mvc.perform(get("/api/admin/dashboard?from=2026-03-01&to=2026-03-31")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completedRevenue", is(0.0)))
                .andExpect(jsonPath("$.expenseTotal", is(0.0)))
                .andExpect(jsonPath("$.estimatedNet", is(0.0)))
                .andExpect(jsonPath("$.totalOrders", is(0)))
                .andExpect(jsonPath("$.completedOrders", is(0)))
                .andExpect(jsonPath("$.cancelledOrders", is(0)))
                .andExpect(jsonPath("$.newCustomers", is(0)))
                .andExpect(jsonPath("$.orderStatusBreakdown.PENDING", is(0)))
                .andExpect(jsonPath("$.orderStatusBreakdown.COMPLETED", is(0)))
                .andExpect(jsonPath("$.topProducts", hasSize(0)))
                // 31 days in March
                .andExpect(jsonPath("$.dailySeries", hasSize(31)));
    }

    // ==================================================
    // 3. REVENUE ISOLATION & ORDER STATUSES
    // ==================================================

    @Test
    void revenueSemantics_onlyCompletedOrdersContributeToRevenue() throws Exception {
        LocalDateTime dt = LocalDateTime.of(2026, 3, 15, 10, 0);

        createOrder("COMPLETED", 500000.0, dt);
        createOrder("PENDING", 200000.0, dt);
        createOrder("PAID", 300000.0, dt);
        createOrder("PROCESSING", 400000.0, dt);
        createOrder("SHIPPING", 150000.0, dt);
        createOrder("CANCELLED", 250000.0, dt);

        mvc.perform(get("/api/admin/dashboard?from=2026-03-01&to=2026-03-31")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                // Only COMPLETED counts toward revenue
                .andExpect(jsonPath("$.completedRevenue", is(500000.0)))
                .andExpect(jsonPath("$.totalOrders", is(6)))
                .andExpect(jsonPath("$.completedOrders", is(1)))
                .andExpect(jsonPath("$.cancelledOrders", is(1)))
                // Order status breakdown contains all 6 statuses
                .andExpect(jsonPath("$.orderStatusBreakdown.PENDING", is(1)))
                .andExpect(jsonPath("$.orderStatusBreakdown.PAID", is(1)))
                .andExpect(jsonPath("$.orderStatusBreakdown.PROCESSING", is(1)))
                .andExpect(jsonPath("$.orderStatusBreakdown.SHIPPING", is(1)))
                .andExpect(jsonPath("$.orderStatusBreakdown.COMPLETED", is(1)))
                .andExpect(jsonPath("$.orderStatusBreakdown.CANCELLED", is(1)));
    }

    // ==================================================
    // 4. EXPENSE & ESTIMATED NET
    // ==================================================

    @Test
    void expenseAndEstimatedNet() throws Exception {
        createOrder("COMPLETED", 1000000.0, LocalDateTime.of(2026, 3, 10, 9, 0));
        createExpense("Chỉ thêu cotton", 350000.0, LocalDate.of(2026, 3, 12));
        createExpense("Vải lanh thô", 150000.0, LocalDate.of(2026, 3, 14));

        mvc.perform(get("/api/admin/dashboard?from=2026-03-01&to=2026-03-31")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completedRevenue", is(1000000.0)))
                .andExpect(jsonPath("$.expenseTotal", is(500000.0)))
                // 1,000,000 - 500,000 = 500,000
                .andExpect(jsonPath("$.estimatedNet", is(500000.0)));
    }

    // ==================================================
    // 5. DATE RANGE INCLUSION & OUTSIDE EXCLUSION
    // ==================================================

    @Test
    void dateRange_inclusiveAndExcludesOutside() throws Exception {
        // Inside range (2026-03-10 to 2026-03-20)
        createOrder("COMPLETED", 200000.0, LocalDateTime.of(2026, 3, 10, 0, 0, 1));
        createOrder("COMPLETED", 300000.0, LocalDateTime.of(2026, 3, 20, 23, 59, 59));
        createExpense("Expense inside", 50000.0, LocalDate.of(2026, 3, 15));

        // Outside range (before & after)
        createOrder("COMPLETED", 900000.0, LocalDateTime.of(2026, 3, 9, 23, 59, 59));
        createOrder("COMPLETED", 900000.0, LocalDateTime.of(2026, 3, 21, 0, 0, 1));
        createExpense("Expense before", 80000.0, LocalDate.of(2026, 3, 9));
        createExpense("Expense after", 80000.0, LocalDate.of(2026, 3, 21));

        mvc.perform(get("/api/admin/dashboard?from=2026-03-10&to=2026-03-20")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completedRevenue", is(500000.0)))
                .andExpect(jsonPath("$.expenseTotal", is(50000.0)))
                .andExpect(jsonPath("$.estimatedNet", is(450000.0)))
                .andExpect(jsonPath("$.totalOrders", is(2)))
                .andExpect(jsonPath("$.dailySeries", hasSize(11)));
    }

    @Test
    void dateRange_invalidFromAfterTo_returns400() throws Exception {
        mvc.perform(get("/api/admin/dashboard?from=2026-03-31&to=2026-03-01")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_DASHBOARD_RANGE")));
    }

    // ==================================================
    // 6. NEW CUSTOMERS (ROLE_USER ONLY)
    // ==================================================

    @Test
    void newCustomers_countsOnlyRoleUserWithinRange() throws Exception {
        // User created inside range (regularUser created in setUp at 2026-03-10)
        createFullUser("Customer Two", "user2@min.test", User.Role.USER, LocalDateTime.of(2026, 3, 15, 8, 0));
        // Admin created inside range (should NOT be counted)
        createFullUser("Admin Two", "admin2@min.test", User.Role.ADMIN, LocalDateTime.of(2026, 3, 15, 8, 0));
        // User created outside range
        createFullUser("Customer Old", "old@min.test", User.Role.USER, LocalDateTime.of(2026, 1, 1, 0, 0));

        mvc.perform(get("/api/admin/dashboard?from=2026-03-01&to=2026-03-31")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                // regularUser (from setUp) + Customer Two = 2
                .andExpect(jsonPath("$.newCustomers", is(2)));
    }

    // ==================================================
    // 7. TOP PRODUCTS (COMPLETED ORDERS ONLY)
    // ==================================================

    @Test
    void topProducts_onlyFromCompletedOrders() throws Exception {
        Product p1 = createProduct("Khăn thêu hoa cúc", 150000.0);
        Product p2 = createProduct("Túi vải thêu sen", 250000.0);
        Product p3 = createProduct("Áo dài thêu rồng", 800000.0);

        LocalDateTime dt = LocalDateTime.of(2026, 3, 15, 12, 0);

        // COMPLETED order: 3x p1 (450k), 1x p2 (250k)
        createOrderWithItem("COMPLETED", 700000.0, dt, p1, 3, 150000.0);
        createOrderWithItem("COMPLETED", 700000.0, dt, p2, 1, 250000.0);

        // CANCELLED or PENDING order: 10x p3 (should NOT count)
        createOrderWithItem("CANCELLED", 8000000.0, dt, p3, 10, 800000.0);
        createOrderWithItem("PENDING", 8000000.0, dt, p3, 5, 800000.0);

        mvc.perform(get("/api/admin/dashboard?from=2026-03-01&to=2026-03-31")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.topProducts", hasSize(2)))
                .andExpect(jsonPath("$.topProducts[0].productId", is(p1.getId().intValue())))
                .andExpect(jsonPath("$.topProducts[0].productName", is("Khăn thêu hoa cúc")))
                .andExpect(jsonPath("$.topProducts[0].quantitySold", is(3)))
                .andExpect(jsonPath("$.topProducts[0].revenueContribution", is(450000.0)))
                .andExpect(jsonPath("$.topProducts[1].productId", is(p2.getId().intValue())))
                .andExpect(jsonPath("$.topProducts[1].productName", is("Túi vải thêu sen")))
                .andExpect(jsonPath("$.topProducts[1].quantitySold", is(1)))
                .andExpect(jsonPath("$.topProducts[1].revenueContribution", is(250000.0)));
    }

    // ==================================================
    // 8. DAILY SERIES INTEGRITY
    // ==================================================

    @Test
    void dailySeries_containsEveryDayWithCorrectAggregates() throws Exception {
        createOrder("COMPLETED", 200000.0, LocalDateTime.of(2026, 3, 1, 10, 0));
        createExpense("Expense day 1", 50000.0, LocalDate.of(2026, 3, 1));
        createExpense("Expense day 3", 80000.0, LocalDate.of(2026, 3, 3));

        mvc.perform(get("/api/admin/dashboard?from=2026-03-01&to=2026-03-03")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailySeries", hasSize(3)))
                // Day 1
                .andExpect(jsonPath("$.dailySeries[0].date", is("2026-03-01")))
                .andExpect(jsonPath("$.dailySeries[0].completedRevenue", is(200000.0)))
                .andExpect(jsonPath("$.dailySeries[0].expenseTotal", is(50000.0)))
                // Day 2 (empty, must be 0.0)
                .andExpect(jsonPath("$.dailySeries[1].date", is("2026-03-02")))
                .andExpect(jsonPath("$.dailySeries[1].completedRevenue", is(0.0)))
                .andExpect(jsonPath("$.dailySeries[1].expenseTotal", is(0.0)))
                // Day 3
                .andExpect(jsonPath("$.dailySeries[2].date", is("2026-03-03")))
                .andExpect(jsonPath("$.dailySeries[2].completedRevenue", is(0.0)))
                .andExpect(jsonPath("$.dailySeries[2].expenseTotal", is(80000.0)));
    }
}
