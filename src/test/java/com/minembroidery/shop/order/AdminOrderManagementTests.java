package com.minembroidery.shop.order;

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
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:admin-order-mgmt-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=true"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AdminOrderManagementTests {

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired ProductRepository productRepository;
    @Autowired OrderRepository orderRepository;
    @Autowired OrderItemRepository orderItemRepository;
    @Autowired MvpJwtService jwt;
    @Autowired ObjectMapper json;

    private User adminUser;
    private User customerA;
    private User customerB;
    private String tokenAdmin;
    private String tokenUser;
    private Product sampleProduct;

    @BeforeEach
    void setup() {
        orderItemRepository.deleteAll();
        orderRepository.deleteAll();
        productRepository.deleteAll();
        userRepository.deleteAll();

        adminUser = createUser("Admin Boss", "admin@minembroidery.test", User.Role.ADMIN);
        customerA = createUser("Nguyễn Văn A", "nguyenvana@gmail.com", User.Role.USER);
        customerB = createUser("Trần Thị B", "tranthib@yahoo.com", User.Role.USER);

        tokenAdmin = jwt.issue(adminUser);
        tokenUser = jwt.issue(customerA);

        sampleProduct = createProduct("Khăn thêu hoa", 150000.0);
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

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

    private Product createProduct(String name, double price) {
        Product p = new Product();
        p.setName(name);
        p.setPrice(price);
        p.setStock(50);
        p.setIsActive(true);
        p.setEnableDiscount(false);
        p.setDiscountPercent(0.0);
        p.setTrongLuongRieng(200);
        return productRepository.saveAndFlush(p);
    }

    private Order buildOrder(User user, String name, String phone, String status, LocalDateTime createdAt) {
        Order o = new Order();
        o.setUser(user);
        o.setCustomerName(name);
        o.setCustomerPhone(phone);
        o.setShippingAddress("123 Phố Huế, Hà Nội");
        o.setPaymentMethod("COD");
        o.setStatus(status);
        o.setShippingFee(30000.0);
        o.setIsExpressShipping(false);
        o.setTotalAmount(180000.0);
        o.setCreatedAt(createdAt);

        OrderItem item = new OrderItem();
        item.setOrder(o);
        item.setProduct(sampleProduct);
        item.setQuantity(1);
        item.setPrice(150000.0);
        item.setNote("");

        o.setItems(new ArrayList<>(List.of(item)));
        return orderRepository.saveAndFlush(o);
    }

    private JsonNode fetchOrders(String query) throws Exception {
        MvcResult res = mvc.perform(get("/api/orders" + (query.isEmpty() ? "" : "?" + query))
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andReturn();
        return json.readTree(res.getResponse().getContentAsString());
    }

    // ── Pagination Tests (1 - 7) ──────────────────────────────────────────────

    @Test
    void test1_defaultPageAndSize() throws Exception {
        // Create 25 orders
        LocalDateTime baseTime = LocalDateTime.of(2026, 9, 1, 10, 0);
        for (int i = 1; i <= 25; i++) {
            buildOrder(customerA, "Customer " + i, "09000000" + (i < 10 ? "0" + i : i), "PENDING", baseTime.plusMinutes(i));
        }

        JsonNode root = fetchOrders("");
        assertThat(root.get("page").asInt()).isEqualTo(0);
        assertThat(root.get("size").asInt()).isEqualTo(20);
        assertThat(root.get("totalElements").asLong()).isEqualTo(25);
        assertThat(root.get("totalPages").asInt()).isEqualTo(2);
        assertThat(root.get("first").asBoolean()).isTrue();
        assertThat(root.get("last").asBoolean()).isFalse();
        assertThat(root.get("content").size()).isEqualTo(20);

        // Verify items were eagerly fetched and mapped without N+1
        JsonNode firstItem = root.get("content").get(0).get("items").get(0);
        assertThat(firstItem.get("productName").asText()).isEqualTo("Khăn thêu hoa");
    }

    @Test
    void test2_page0_returnsNewestFirst() throws Exception {
        LocalDateTime baseTime = LocalDateTime.of(2026, 9, 1, 10, 0);
        Order o1 = buildOrder(customerA, "Old Order", "0900000001", "PENDING", baseTime);
        Order o2 = buildOrder(customerA, "Mid Order", "0900000002", "PENDING", baseTime.plusHours(1));
        Order o3 = buildOrder(customerA, "New Order", "0900000003", "PENDING", baseTime.plusHours(2));

        JsonNode root = fetchOrders("page=0&size=10");
        JsonNode content = root.get("content");
        assertThat(content.size()).isEqualTo(3);
        assertThat(content.get(0).get("id").asLong()).isEqualTo(o3.getId());
        assertThat(content.get(1).get("id").asLong()).isEqualTo(o2.getId());
        assertThat(content.get(2).get("id").asLong()).isEqualTo(o1.getId());
    }

    @Test
    void test3_nextPageReturnsCorrectItems() throws Exception {
        LocalDateTime baseTime = LocalDateTime.of(2026, 9, 1, 10, 0);
        List<Long> ids = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            Order o = buildOrder(customerA, "Cust " + i, "090000000" + i, "PENDING", baseTime.plusMinutes(i));
            ids.add(0, o.getId()); // newest first
        }

        JsonNode page0 = fetchOrders("page=0&size=2");
        assertThat(page0.get("content").size()).isEqualTo(2);
        assertThat(page0.get("content").get(0).get("id").asLong()).isEqualTo(ids.get(0));
        assertThat(page0.get("content").get(1).get("id").asLong()).isEqualTo(ids.get(1));
        assertThat(page0.get("first").asBoolean()).isTrue();
        assertThat(page0.get("last").asBoolean()).isFalse();

        JsonNode page1 = fetchOrders("page=1&size=2");
        assertThat(page1.get("content").size()).isEqualTo(2);
        assertThat(page1.get("content").get(0).get("id").asLong()).isEqualTo(ids.get(2));
        assertThat(page1.get("content").get(1).get("id").asLong()).isEqualTo(ids.get(3));
        assertThat(page1.get("first").asBoolean()).isFalse();
        assertThat(page1.get("last").asBoolean()).isFalse();

        JsonNode page2 = fetchOrders("page=2&size=2");
        assertThat(page2.get("content").size()).isEqualTo(1);
        assertThat(page2.get("content").get(0).get("id").asLong()).isEqualTo(ids.get(4));
        assertThat(page2.get("first").asBoolean()).isFalse();
        assertThat(page2.get("last").asBoolean()).isTrue();
    }

    @Test
    void test4_totalElementsCorrect() throws Exception {
        for (int i = 1; i <= 7; i++) {
            buildOrder(customerA, "User " + i, "090000000" + i, "PROCESSING", LocalDateTime.now().minusMinutes(i));
        }

        JsonNode root = fetchOrders("page=0&size=5");
        assertThat(root.get("totalElements").asLong()).isEqualTo(7);
        assertThat(root.get("content").size()).isEqualTo(5);
    }

    @Test
    void test5_totalPagesCorrect() throws Exception {
        for (int i = 1; i <= 10; i++) {
            buildOrder(customerA, "User " + i, "090000000" + i, "COMPLETED", LocalDateTime.now().minusMinutes(i));
        }

        JsonNode root = fetchOrders("page=0&size=3");
        assertThat(root.get("totalElements").asLong()).isEqualTo(10);
        assertThat(root.get("totalPages").asInt()).isEqualTo(4); // ceil(10 / 3) = 4
    }

    @Test
    void test6_sizeGreaterThanMax_clampedTo100() throws Exception {
        for (int i = 1; i <= 3; i++) {
            buildOrder(customerA, "Cust " + i, "090000000" + i, "PENDING", LocalDateTime.now().minusMinutes(i));
        }

        JsonNode root = fetchOrders("page=0&size=200");
        assertThat(root.get("size").asInt()).isEqualTo(100);
        assertThat(root.get("content").size()).isEqualTo(3);
    }

    @Test
    void test7_negativePageOrSize_rejected() throws Exception {
        mvc.perform(get("/api/orders?page=-1")
                .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/orders?size=0")
                .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest());
    }

    // ── Status Filter Tests (8 - 11) ──────────────────────────────────────────

    @Test
    void test8_filterPending() throws Exception {
        buildOrder(customerA, "A", "0901", "PENDING", LocalDateTime.now().minusMinutes(1));
        buildOrder(customerA, "B", "0902", "PROCESSING", LocalDateTime.now().minusMinutes(2));
        buildOrder(customerA, "C", "0903", "CANCELLED", LocalDateTime.now().minusMinutes(3));

        JsonNode root = fetchOrders("status=PENDING");
        assertThat(root.get("totalElements").asLong()).isEqualTo(1);
        assertThat(root.get("content").get(0).get("status").asText()).isEqualTo("PENDING");
    }

    @Test
    void test9_filterProcessing() throws Exception {
        buildOrder(customerA, "A", "0901", "PENDING", LocalDateTime.now().minusMinutes(1));
        buildOrder(customerA, "B", "0902", "PROCESSING", LocalDateTime.now().minusMinutes(2));
        buildOrder(customerA, "C", "0903", "PROCESSING", LocalDateTime.now().minusMinutes(3));

        JsonNode root = fetchOrders("status=PROCESSING");
        assertThat(root.get("totalElements").asLong()).isEqualTo(2);
        for (JsonNode o : root.get("content")) {
            assertThat(o.get("status").asText()).isEqualTo("PROCESSING");
        }
    }

    @Test
    void test10_filterLowercaseStatus() throws Exception {
        buildOrder(customerA, "A", "0901", "SHIPPING", LocalDateTime.now());

        JsonNode root = fetchOrders("status=shipping");
        assertThat(root.get("totalElements").asLong()).isEqualTo(1);
        assertThat(root.get("content").get(0).get("status").asText()).isEqualTo("SHIPPING");
    }

    @Test
    void test11_invalidStatus_reject() throws Exception {
        mvc.perform(get("/api/orders?status=FOOBAR")
                .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_ORDER_STATUS"));

        mvc.perform(get("/api/orders?status=DELIVERED")
                .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_ORDER_STATUS"));
    }

    // ── Search Tests (12 - 17) ────────────────────────────────────────────────

    @Test
    void test12_searchByOrderId() throws Exception {
        Order o1 = buildOrder(customerA, "Cust One", "0901", "PENDING", LocalDateTime.now().minusMinutes(10));
        Order o2 = buildOrder(customerA, "Cust Two", "0902", "PENDING", LocalDateTime.now().minusMinutes(5));

        JsonNode root = fetchOrders("q=" + o1.getId());
        assertThat(root.get("totalElements").asLong()).isEqualTo(1);
        assertThat(root.get("content").get(0).get("id").asLong()).isEqualTo(o1.getId());
    }

    @Test
    void test13_searchCustomerName() throws Exception {
        buildOrder(customerA, "Nguyễn Minh Châu", "0901", "PENDING", LocalDateTime.now());
        buildOrder(customerB, "Lê Hoài An", "0902", "PENDING", LocalDateTime.now());

        JsonNode root = fetchOrders("q=minh châu");
        assertThat(root.get("totalElements").asLong()).isEqualTo(1);
        assertThat(root.get("content").get(0).get("customerName").asText()).isEqualTo("Nguyễn Minh Châu");
    }

    @Test
    void test14_searchCustomerPhone() throws Exception {
        buildOrder(customerA, "User A", "0912888999", "PENDING", LocalDateTime.now());
        buildOrder(customerB, "User B", "0987111222", "PENDING", LocalDateTime.now());

        JsonNode root = fetchOrders("q=888999");
        assertThat(root.get("totalElements").asLong()).isEqualTo(1);
        assertThat(root.get("content").get(0).get("customerPhone").asText()).isEqualTo("0912888999");
    }

    @Test
    void test15_searchUserEmail() throws Exception {
        buildOrder(customerA, "Khách 1", "0901", "PENDING", LocalDateTime.now()); // email: nguyenvana@gmail.com
        buildOrder(customerB, "Khách 2", "0902", "PENDING", LocalDateTime.now()); // email: tranthib@yahoo.com

        JsonNode root = fetchOrders("q=tranthib");
        assertThat(root.get("totalElements").asLong()).isEqualTo(1);
        assertThat(root.get("content").get(0).get("customerName").asText()).isEqualTo("Khách 2");
    }

    @Test
    void test16_noMatch_returnsEmptyContentNotError() throws Exception {
        buildOrder(customerA, "User A", "0901", "PENDING", LocalDateTime.now());

        JsonNode root = fetchOrders("q=nonexistentpatternxyz");
        assertThat(root.get("totalElements").asLong()).isEqualTo(0);
        assertThat(root.get("content").size()).isEqualTo(0);
        assertThat(root.get("totalPages").asInt()).isEqualTo(0);
    }

    @Test
    void test17_blankQ_sameAsNoQ() throws Exception {
        buildOrder(customerA, "User A", "0901", "PENDING", LocalDateTime.now().minusMinutes(2));
        buildOrder(customerB, "User B", "0902", "PROCESSING", LocalDateTime.now().minusMinutes(1));

        JsonNode root = fetchOrders("q=   ");
        assertThat(root.get("totalElements").asLong()).isEqualTo(2);
    }

    // ── Combined Tests (18 - 19) ──────────────────────────────────────────────

    @Test
    void test18_statusAndQCombined() throws Exception {
        buildOrder(customerA, "Nguyễn Văn A", "0901", "PENDING", LocalDateTime.now().minusMinutes(3));
        buildOrder(customerA, "Nguyễn Văn A", "0901", "CANCELLED", LocalDateTime.now().minusMinutes(2));
        buildOrder(customerB, "Trần Thị B", "0902", "PENDING", LocalDateTime.now().minusMinutes(1));

        JsonNode root = fetchOrders("status=PENDING&q=nguyễn văn a");
        assertThat(root.get("totalElements").asLong()).isEqualTo(1);
        assertThat(root.get("content").get(0).get("status").asText()).isEqualTo("PENDING");
        assertThat(root.get("content").get(0).get("customerName").asText()).isEqualTo("Nguyễn Văn A");
    }

    @Test
    void test19_paginationAndFilterPreservesMetadata() throws Exception {
        LocalDateTime baseTime = LocalDateTime.of(2026, 9, 5, 10, 0);
        for (int i = 1; i <= 6; i++) {
            buildOrder(customerA, "Target " + i, "090000000" + i, "PROCESSING", baseTime.plusMinutes(i));
        }
        for (int i = 1; i <= 4; i++) {
            buildOrder(customerA, "Other " + i, "091000000" + i, "PENDING", baseTime.plusMinutes(i));
        }

        JsonNode root = fetchOrders("status=PROCESSING&q=Target&page=0&size=4");
        assertThat(root.get("totalElements").asLong()).isEqualTo(6);
        assertThat(root.get("totalPages").asInt()).isEqualTo(2);
        assertThat(root.get("content").size()).isEqualTo(4);
        assertThat(root.get("first").asBoolean()).isTrue();
        assertThat(root.get("last").asBoolean()).isFalse();

        JsonNode page1 = fetchOrders("status=PROCESSING&q=Target&page=1&size=4");
        assertThat(page1.get("content").size()).isEqualTo(2);
        assertThat(page1.get("first").asBoolean()).isFalse();
        assertThat(page1.get("last").asBoolean()).isTrue();
    }

    // ── Security Tests (20 - 22) ──────────────────────────────────────────────

    @Test
    void test20_adminRole_allowed() throws Exception {
        mvc.perform(get("/api/orders")
                .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk());
    }

    @Test
    void test21_userRole_forbidden() throws Exception {
        mvc.perform(get("/api/orders")
                .header("Authorization", "Bearer " + tokenUser))
                .andExpect(status().isForbidden());
    }

    @Test
    void test22_anonymous_unauthorized() throws Exception {
        mvc.perform(get("/api/orders"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }
}
