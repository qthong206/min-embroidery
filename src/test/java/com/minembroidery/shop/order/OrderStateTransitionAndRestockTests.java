package com.minembroidery.shop.order;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.OrderRequest;
import com.minembroidery.shop.dto.OrderStatusUpdateRequest;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:order-transition-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=true"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class OrderStateTransitionAndRestockTests {

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired ProductRepository productRepository;
    @Autowired CartRepository cartRepository;
    @Autowired CartItemRepository cartItemRepository;
    @Autowired AddressRepository addressRepository;
    @Autowired OrderRepository orderRepository;
    @Autowired OrderItemRepository orderItemRepository;
    @Autowired MvpJwtService jwt;
    @Autowired ObjectMapper json;

    private User userA;
    private User adminUser;
    private String tokenA;
    private String tokenAdmin;
    private Address addressA;

    @BeforeEach
    void setup() {
        orderItemRepository.deleteAll();
        orderRepository.deleteAll();
        cartItemRepository.deleteAll();
        cartRepository.deleteAll();
        addressRepository.deleteAll();
        productRepository.deleteAll();
        userRepository.deleteAll();

        Mockito.when(ghtkService.calculateFee(any(), any(), any(), anyInt(), anyBoolean()))
                .thenReturn(30000.0);

        userA = createUser("User A", "usera@example.test", User.Role.USER);
        adminUser = createUser("Admin", "admin@example.test", User.Role.ADMIN);

        tokenA = jwt.issue(userA);
        tokenAdmin = jwt.issue(adminUser);

        addressA = createAddress(userA, "User A", "0912345678", "Hà Nội", "Quận Hoàn Kiếm", "Phường Hàng Bông", "12 Hàng Bông");
    }

    private User createUser(String name, String email, User.Role role) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(UUID.randomUUID() + email);
        u.setRole(role);
        u.setAuthProvider(User.AuthProvider.LOCAL);
        u.setStatus(User.UserStatus.ACTIVE);
        u.setEmailVerifiedAt(LocalDateTime.now());
        return userRepository.saveAndFlush(u);
    }

    private Address createAddress(User user, String name, String phone, String province, String district, String ward, String detail) {
        Address a = new Address();
        a.setUser(user);
        a.setCustomerName(name);
        a.setPhone(phone);
        a.setProvince(province);
        a.setDistrict(district);
        a.setWard(ward);
        a.setDetailAddress(detail);
        a.setIsDefault(true);
        return addressRepository.saveAndFlush(a);
    }

    private Product createProduct(String name, Double price, Integer stock) {
        Product p = new Product();
        p.setName(name);
        p.setPrice(price);
        p.setStock(stock);
        p.setIsActive(true);
        p.setEnableDiscount(false);
        p.setDiscountPercent(0.0);
        p.setTrongLuongRieng(200);
        return productRepository.saveAndFlush(p);
    }

    private void setupCartWithItem(User user, Product product, int quantity) {
        Cart cart = cartRepository.findByUserId(user.getId())
                .orElseGet(() -> {
                    Cart c = new Cart();
                    c.setUser(user);
                    return cartRepository.saveAndFlush(c);
                });
        CartItem item = new CartItem();
        item.setCart(cart);
        item.setProduct(product);
        item.setQuantity(quantity);
        item.setNote("Ghi chú");
        cartItemRepository.saveAndFlush(item);
    }

    private Long createOrderWithSingleProduct(Product product, int quantity) throws Exception {
        setupCartWithItem(userA, product, quantity);
        OrderRequest req = new OrderRequest();
        req.setAddressId(addressA.getId());
        req.setPaymentMethod("COD");

        String res = mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        return json.readTree(res).get("id").asLong();
    }

    private MvcResult updateStatus(Long orderId, String targetStatus) throws Exception {
        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus(targetStatus);
        return mvc.perform(put("/api/orders/" + orderId + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andReturn();
    }

    // ── 1. Transition rules tests ────────────────────────────────────────────

    @Test
    void test1_pendingToProcessing_accepted() throws Exception {
        Product p = createProduct("SP 1", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        MvcResult result = updateStatus(orderId, "PROCESSING");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);

        Order reloaded = orderRepository.findById(orderId).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("PROCESSING");
        assertThat(reloaded.getCompletedAt()).isNull();
    }

    @Test
    void test2_pendingToCancelled_accepted() throws Exception {
        Product p = createProduct("SP 2", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        MvcResult result = updateStatus(orderId, "CANCELLED");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);

        Order reloaded = orderRepository.findById(orderId).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("CANCELLED");
    }

    @Test
    void test3_pendingToCompleted_rejected() throws Exception {
        Product p = createProduct("SP 3", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        MvcResult result = updateStatus(orderId, "COMPLETED");
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(result.getResponse().getContentAsString()).contains("INVALID_ORDER_STATUS_TRANSITION");

        // Old status intact
        Order reloaded = orderRepository.findById(orderId).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("PENDING");
    }

    @Test
    void test4_processingToShipping_accepted() throws Exception {
        Product p = createProduct("SP 4", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        updateStatus(orderId, "PROCESSING");
        MvcResult result = updateStatus(orderId, "SHIPPING");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);

        Order reloaded = orderRepository.findById(orderId).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("SHIPPING");
    }

    @Test
    void test5_shippingToCompleted_accepted() throws Exception {
        Product p = createProduct("SP 5", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        updateStatus(orderId, "PROCESSING");
        updateStatus(orderId, "SHIPPING");
        MvcResult result = updateStatus(orderId, "COMPLETED");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);

        Order reloaded = orderRepository.findById(orderId).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("COMPLETED");
        assertThat(reloaded.getCompletedAt()).isNotNull();
    }

    @Test
    void test6_completedToProcessing_rejected() throws Exception {
        Product p = createProduct("SP 6", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        updateStatus(orderId, "PROCESSING");
        updateStatus(orderId, "SHIPPING");
        updateStatus(orderId, "COMPLETED");

        MvcResult result = updateStatus(orderId, "PROCESSING");
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(result.getResponse().getContentAsString()).contains("INVALID_ORDER_STATUS_TRANSITION");

        Order reloaded = orderRepository.findById(orderId).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("COMPLETED");
    }

    @Test
    void test7_cancelledToPending_rejected() throws Exception {
        Product p = createProduct("SP 7", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        updateStatus(orderId, "CANCELLED");

        MvcResult result = updateStatus(orderId, "PENDING");
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(result.getResponse().getContentAsString()).contains("INVALID_ORDER_STATUS_TRANSITION");

        Order reloaded = orderRepository.findById(orderId).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("CANCELLED");
    }

    @Test
    void test8_invalidTransition_leavesOldStatusUnchanged() throws Exception {
        Product p = createProduct("SP 8", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        updateStatus(orderId, "PROCESSING");

        // Try invalid transition PROCESSING -> PENDING
        MvcResult result = updateStatus(orderId, "PENDING");
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(result.getResponse().getContentAsString()).contains("INVALID_ORDER_STATUS_TRANSITION");

        Order reloaded = orderRepository.findById(orderId).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("PROCESSING");
    }

    @Test
    void test_sameStateTransition_rejected() throws Exception {
        Product p = createProduct("SP Same State", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        // PENDING -> PENDING
        MvcResult result = updateStatus(orderId, "PENDING");
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(result.getResponse().getContentAsString()).contains("INVALID_ORDER_STATUS_TRANSITION");
    }

    @Test
    void test_shippingToCancelled_rejected() throws Exception {
        Product p = createProduct("SP Shipping Cancel", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        updateStatus(orderId, "PROCESSING");
        updateStatus(orderId, "SHIPPING");

        // SHIPPING -> CANCELLED is not allowed
        MvcResult result = updateStatus(orderId, "CANCELLED");
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(result.getResponse().getContentAsString()).contains("INVALID_ORDER_STATUS_TRANSITION");

        Order reloaded = orderRepository.findById(orderId).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("SHIPPING");
    }

    @Test
    void test_paidFulfillmentStatus_rejected() throws Exception {
        Product p = createProduct("SP Paid", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(p, 1);

        // PENDING -> PAID is rejected (PAID removed from fulfillment status)
        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("PAID");
        mvc.perform(put("/api/orders/" + orderId + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    // ── 2. Restock safety tests ──────────────────────────────────────────────

    @Test
    void test9_cancelRestocksSingleProductAccurately() throws Exception {
        Product product = createProduct("SP Single Restock", 100000.0, 10);
        // Order 2 items -> stock becomes 8
        Long orderId = createOrderWithSingleProduct(product, 2);

        Product afterOrder = productRepository.findById(product.getId()).orElseThrow();
        assertThat(afterOrder.getStock()).isEqualTo(8);

        // Cancel order -> stock must return to 10
        MvcResult res = updateStatus(orderId, "CANCELLED");
        assertThat(res.getResponse().getStatus()).isEqualTo(200);

        Product afterCancel = productRepository.findById(product.getId()).orElseThrow();
        assertThat(afterCancel.getStock()).isEqualTo(10);
    }

    @Test
    void test10_cancelRestocksMultipleProductsAccurately() throws Exception {
        Product pA = createProduct("SP Multi A", 100000.0, 10);
        Product pB = createProduct("SP Multi B", 200000.0, 15);

        setupCartWithItem(userA, pA, 2);
        setupCartWithItem(userA, pB, 3);

        OrderRequest req = new OrderRequest();
        req.setAddressId(addressA.getId());
        req.setPaymentMethod("COD");

        String res = mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        Long orderId = json.readTree(res).get("id").asLong();

        assertThat(productRepository.findById(pA.getId()).orElseThrow().getStock()).isEqualTo(8);
        assertThat(productRepository.findById(pB.getId()).orElseThrow().getStock()).isEqualTo(12);

        // Cancel order
        updateStatus(orderId, "CANCELLED");

        assertThat(productRepository.findById(pA.getId()).orElseThrow().getStock()).isEqualTo(10);
        assertThat(productRepository.findById(pB.getId()).orElseThrow().getStock()).isEqualTo(15);
    }

    @Test
    void test11_cancelRestocksQuantityGreaterThanOne() throws Exception {
        Product product = createProduct("SP Large Qty", 50000.0, 20);
        Long orderId = createOrderWithSingleProduct(product, 7);

        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(13);

        updateStatus(orderId, "CANCELLED");

        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(20);
    }

    @Test
    void test12_nonCancelTransitionDoesNotChangeStock() throws Exception {
        Product product = createProduct("SP No Restock", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(product, 3);

        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(7);

        // PENDING -> PROCESSING
        updateStatus(orderId, "PROCESSING");
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(7);

        // PROCESSING -> SHIPPING
        updateStatus(orderId, "SHIPPING");
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(7);

        // SHIPPING -> COMPLETED
        updateStatus(orderId, "COMPLETED");
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(7);
    }

    // ── 3. Idempotency and Concurrency ───────────────────────────────────────

    @Test
    void test13_cancelSucceedsOnce() throws Exception {
        Product product = createProduct("SP Cancel Once", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(product, 2);

        MvcResult result = updateStatus(orderId, "CANCELLED");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);

        Order order = orderRepository.findById(orderId).orElseThrow();
        assertThat(order.getStatus()).isEqualTo("CANCELLED");
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(10);
    }

    @Test
    void test14_repeatedCancelDoesNotDoubleRestock() throws Exception {
        Product product = createProduct("SP Repeat Cancel", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(product, 2);

        // First cancel succeeds
        MvcResult res1 = updateStatus(orderId, "CANCELLED");
        assertThat(res1.getResponse().getStatus()).isEqualTo(200);
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(10);

        // Second cancel must be rejected
        MvcResult res2 = updateStatus(orderId, "CANCELLED");
        assertThat(res2.getResponse().getStatus()).isEqualTo(400);
        assertThat(res2.getResponse().getContentAsString()).contains("INVALID_ORDER_STATUS_TRANSITION");

        // Stock must remain 10, NOT 12!
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(10);
    }

    @Test
    void test15_concurrentCancelRequests_restockExactlyOnce() throws Exception {
        Product product = createProduct("SP Concurrency Cancel", 100000.0, 10);
        Long orderId = createOrderWithSingleProduct(product, 4);

        // Stock is now 6
        assertThat(productRepository.findById(product.getId()).orElseThrow().getStock()).isEqualTo(6);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch readyLatch = new CountDownLatch(2);
        CountDownLatch startLatch = new CountDownLatch(1);

        Callable<MvcResult> task1 = () -> {
            readyLatch.countDown();
            startLatch.await();
            return updateStatus(orderId, "CANCELLED");
        };

        Callable<MvcResult> task2 = () -> {
            readyLatch.countDown();
            startLatch.await();
            return updateStatus(orderId, "CANCELLED");
        };

        Future<MvcResult> f1 = executor.submit(task1);
        Future<MvcResult> f2 = executor.submit(task2);

        readyLatch.await(5, TimeUnit.SECONDS);
        startLatch.countDown();

        MvcResult r1 = f1.get(10, TimeUnit.SECONDS);
        MvcResult r2 = f2.get(10, TimeUnit.SECONDS);
        executor.shutdown();

        List<Integer> statuses = List.of(r1.getResponse().getStatus(), r2.getResponse().getStatus());
        // Exactly one must succeed (200), and the other must fail with 400
        assertThat(statuses).containsExactlyInAnyOrder(200, 400);

        // Final order status is CANCELLED
        Order order = orderRepository.findById(orderId).orElseThrow();
        assertThat(order.getStatus()).isEqualTo("CANCELLED");

        // Stock must be restocked EXACTLY ONCE: 6 + 4 = 10, NEVER 14!
        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getStock()).isEqualTo(10);
    }
}
