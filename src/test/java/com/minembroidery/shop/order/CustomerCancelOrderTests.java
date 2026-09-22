package com.minembroidery.shop.order;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.OrderPaymentStatusUpdateRequest;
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
        "spring.datasource.url=jdbc:h2:mem:customer-cancel-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=true"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class CustomerCancelOrderTests {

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
    private User userB;
    private User adminUser;
    private String tokenA;
    private String tokenB;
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
        userB = createUser("User B", "userb@example.test", User.Role.USER);
        adminUser = createUser("Admin", "admin@example.test", User.Role.ADMIN);

        tokenA = jwt.issue(userA);
        tokenB = jwt.issue(userB);
        tokenAdmin = jwt.issue(adminUser);

        addressA = createAddress(userA, "User A", "0912345678",
                "Hà Nội", "Quận Hoàn Kiếm", "Phường Hàng Bông", "12 Hàng Bông");
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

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

    private Address createAddress(User user, String name, String phone, String province,
                                   String district, String ward, String detail) {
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

    private Product createProduct(String name, int stock) {
        Product p = new Product();
        p.setName(name);
        p.setPrice(100000.0);
        p.setStock(stock);
        p.setIsActive(true);
        p.setEnableDiscount(false);
        p.setDiscountPercent(0.0);
        p.setTrongLuongRieng(200);
        return productRepository.saveAndFlush(p);
    }

    private Long createOrder(String token, Address address, Product product, int qty) throws Exception {
        Cart cart = cartRepository.findByUserId(userA.getId()).orElseGet(() -> {
            Cart c = new Cart(); c.setUser(userA); return cartRepository.saveAndFlush(c);
        });
        CartItem item = new CartItem();
        item.setCart(cart); item.setProduct(product); item.setQuantity(qty); item.setNote("");
        cartItemRepository.saveAndFlush(item);

        OrderRequest req = new OrderRequest();
        req.setAddressId(address.getId());
        req.setPaymentMethod("COD");

        String res = mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("id").asLong();
    }

    private MvcResult customerCancel(String token, Long orderId) throws Exception {
        return mvc.perform(post("/api/orders/" + orderId + "/cancel")
                .header("Authorization", "Bearer " + token))
                .andReturn();
    }

    private void adminSetStatus(Long orderId, String status) throws Exception {
        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus(status);
        mvc.perform(put("/api/orders/" + orderId + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk());
    }

    // ── Tests ─────────────────────────────────────────────────────────────────

    // 1. Owner USER cancels PENDING order → 200
    @Test
    void test1_ownerCancelPending_succeeds() throws Exception {
        Product p = createProduct("SP 1", 10);
        Long orderId = createOrder(tokenA, addressA, p, 2);

        MvcResult r = customerCancel(tokenA, orderId);
        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        assertThat(r.getResponse().getContentAsString()).contains("\"status\":\"CANCELLED\"");

        assertThat(orderRepository.findById(orderId).orElseThrow().getStatus()).isEqualTo("CANCELLED");
    }

    // 2. Different USER cannot cancel another user's order → 400 INVALID_REQUEST
    @Test
    void test2_otherUserCancel_denied() throws Exception {
        Product p = createProduct("SP 2", 10);
        Long orderId = createOrder(tokenA, addressA, p, 1);

        MvcResult r = customerCancel(tokenB, orderId);
        assertThat(r.getResponse().getStatus()).isEqualTo(400);
        assertThat(r.getResponse().getContentAsString()).contains("INVALID_REQUEST");

        // Order must still be PENDING
        assertThat(orderRepository.findById(orderId).orElseThrow().getStatus()).isEqualTo("PENDING");
    }

    // 3. Anonymous → 401
    @Test
    void test3_anonymous_unauthorized() throws Exception {
        Product p = createProduct("SP 3", 10);
        Long orderId = createOrder(tokenA, addressA, p, 1);

        mvc.perform(post("/api/orders/" + orderId + "/cancel"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    // 4. Customer cancel PENDING with paymentStatus PAID → 400 PAID_ORDER_CANNOT_CANCEL
    @Test
    void test4_customerCancelPaid_rejected() throws Exception {
        Product p = createProduct("SP 4", 10);
        Long orderId = createOrder(tokenA, addressA, p, 1);
        // Confirm payment via admin endpoint (order stays PENDING, paymentStatus becomes PAID)
        OrderPaymentStatusUpdateRequest payReq = new OrderPaymentStatusUpdateRequest();
        payReq.setPaymentStatus("PAID");
        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(payReq)))
                .andExpect(status().isOk());

        MvcResult r = customerCancel(tokenA, orderId);
        assertThat(r.getResponse().getStatus()).isEqualTo(400);
        assertThat(r.getResponse().getContentAsString()).contains("PAID_ORDER_CANNOT_CANCEL");

        // Verify stock unchanged
        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(9);
    }

    // 5. Customer cancel PROCESSING → 400 ORDER_CANNOT_BE_CANCELLED
    @Test
    void test5_customerCancelProcessing_rejected() throws Exception {
        Product p = createProduct("SP 5", 10);
        Long orderId = createOrder(tokenA, addressA, p, 1);
        adminSetStatus(orderId, "PROCESSING");

        MvcResult r = customerCancel(tokenA, orderId);
        assertThat(r.getResponse().getStatus()).isEqualTo(400);
        assertThat(r.getResponse().getContentAsString()).contains("ORDER_CANNOT_BE_CANCELLED");
    }

    // 6. Customer cancel SHIPPING → 400 ORDER_CANNOT_BE_CANCELLED
    @Test
    void test6_customerCancelShipping_rejected() throws Exception {
        Product p = createProduct("SP 6", 10);
        Long orderId = createOrder(tokenA, addressA, p, 1);
        adminSetStatus(orderId, "PROCESSING");
        adminSetStatus(orderId, "SHIPPING");

        MvcResult r = customerCancel(tokenA, orderId);
        assertThat(r.getResponse().getStatus()).isEqualTo(400);
        assertThat(r.getResponse().getContentAsString()).contains("ORDER_CANNOT_BE_CANCELLED");
    }

    // 7. Customer cancel COMPLETED → 400 ORDER_CANNOT_BE_CANCELLED
    @Test
    void test7_customerCancelCompleted_rejected() throws Exception {
        Product p = createProduct("SP 7", 10);
        Long orderId = createOrder(tokenA, addressA, p, 1);
        adminSetStatus(orderId, "PROCESSING");
        adminSetStatus(orderId, "SHIPPING");
        adminSetStatus(orderId, "COMPLETED");

        MvcResult r = customerCancel(tokenA, orderId);
        assertThat(r.getResponse().getStatus()).isEqualTo(400);
        assertThat(r.getResponse().getContentAsString()).contains("ORDER_CANNOT_BE_CANCELLED");
    }

    // 8. Customer cancel already CANCELLED → 400 ORDER_CANNOT_BE_CANCELLED
    @Test
    void test8_customerCancelAlreadyCancelled_rejected() throws Exception {
        Product p = createProduct("SP 8", 10);
        Long orderId = createOrder(tokenA, addressA, p, 1);
        customerCancel(tokenA, orderId); // first cancel succeeds

        MvcResult r = customerCancel(tokenA, orderId); // second cancel must fail
        assertThat(r.getResponse().getStatus()).isEqualTo(400);
        assertThat(r.getResponse().getContentAsString()).contains("ORDER_CANNOT_BE_CANCELLED");
    }

    // 9. Successful cancel restocks exact stock
    @Test
    void test9_cancelRestocksExactStock() throws Exception {
        Product p = createProduct("SP 9", 10);
        Long orderId = createOrder(tokenA, addressA, p, 3);

        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(7);

        MvcResult r = customerCancel(tokenA, orderId);
        assertThat(r.getResponse().getStatus()).isEqualTo(200);

        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(10);
    }

    // 10. Repeated cancel does not double-restock
    @Test
    void test10_repeatedCancelNoDoubleRestock() throws Exception {
        Product p = createProduct("SP 10", 10);
        Long orderId = createOrder(tokenA, addressA, p, 2);

        customerCancel(tokenA, orderId); // succeeds, stock → 10
        customerCancel(tokenA, orderId); // fails ORDER_CANNOT_BE_CANCELLED

        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(10); // NOT 12
    }

    // 11. Concurrent customer cancels → only one restocks
    @Test
    void test11_concurrentCustomerCancel_restockOnce() throws Exception {
        Product p = createProduct("SP 11", 10);
        Long orderId = createOrder(tokenA, addressA, p, 4); // stock → 6

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);

        Callable<MvcResult> task = () -> {
            ready.countDown();
            start.await();
            return customerCancel(tokenA, orderId);
        };

        Future<MvcResult> f1 = executor.submit(task);
        Future<MvcResult> f2 = executor.submit(task);
        ready.await(5, TimeUnit.SECONDS);
        start.countDown();

        MvcResult r1 = f1.get(10, TimeUnit.SECONDS);
        MvcResult r2 = f2.get(10, TimeUnit.SECONDS);
        executor.shutdown();

        List<Integer> statuses = List.of(r1.getResponse().getStatus(), r2.getResponse().getStatus());
        assertThat(statuses).containsExactlyInAnyOrder(200, 400);

        assertThat(orderRepository.findById(orderId).orElseThrow().getStatus()).isEqualTo("CANCELLED");
        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(10); // NOT 14
    }

    // 12. Admin status endpoint regression still works
    @Test
    void test12_adminStatusUpdate_regression() throws Exception {
        Product p = createProduct("SP 12", 10);
        Long orderId = createOrder(tokenA, addressA, p, 1);

        adminSetStatus(orderId, "PROCESSING");
        assertThat(orderRepository.findById(orderId).orElseThrow().getStatus()).isEqualTo("PROCESSING");

        adminSetStatus(orderId, "SHIPPING");
        assertThat(orderRepository.findById(orderId).orElseThrow().getStatus()).isEqualTo("SHIPPING");
    }

    // Race: customer cancel vs admin advance
    @Test
    void test_race_customerCancelVsAdminProcessing() throws Exception {
        Product p = createProduct("SP Race", 10);
        Long orderId = createOrder(tokenA, addressA, p, 2);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);

        Callable<MvcResult> cancelTask = () -> {
            ready.countDown();
            start.await();
            return customerCancel(tokenA, orderId);
        };

        Callable<MvcResult> adminTask = () -> {
            ready.countDown();
            start.await();
            OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
            req.setStatus("PROCESSING");
            return mvc.perform(put("/api/orders/" + orderId + "/status")
                    .header("Authorization", "Bearer " + tokenAdmin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(req)))
                    .andReturn();
        };

        Future<MvcResult> cancelFuture = executor.submit(cancelTask);
        Future<MvcResult> adminFuture = executor.submit(adminTask);
        ready.await(5, TimeUnit.SECONDS);
        start.countDown();

        MvcResult cancelResult = cancelFuture.get(10, TimeUnit.SECONDS);
        MvcResult adminResult = adminFuture.get(10, TimeUnit.SECONDS);
        executor.shutdown();

        int cs = cancelResult.getResponse().getStatus();
        int as = adminResult.getResponse().getStatus();

        // Exactly one must succeed (200) and the other must fail (400)
        assertThat(List.of(cs, as)).containsExactlyInAnyOrder(200, 400);

        // Final state must be coherent
        Order finalOrder = orderRepository.findById(orderId).orElseThrow();
        assertThat(finalOrder.getStatus()).isIn("CANCELLED", "PROCESSING");

        // Stock must not be double-restocked
        int finalStock = productRepository.findById(p.getId()).orElseThrow().getStock();
        if ("CANCELLED".equals(finalOrder.getStatus())) {
            assertThat(finalStock).isEqualTo(10); // 8 + 2 restored
        } else {
            assertThat(finalStock).isEqualTo(8); // not restocked
        }
    }
}
