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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:payment-integration-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=true"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class PaymentIntegrationTests {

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

    private User userCustomer;
    private User adminUser;
    private String tokenCustomer;
    private String tokenAdmin;
    private Address sampleAddress;

    @BeforeEach
    void setUp() {
        orderItemRepository.deleteAll();
        orderRepository.deleteAll();
        cartItemRepository.deleteAll();
        cartRepository.deleteAll();
        addressRepository.deleteAll();
        productRepository.deleteAll();
        userRepository.deleteAll();

        Mockito.when(ghtkService.calculateFee(anyString(), any(), anyString(), anyInt(), anyBoolean()))
                .thenReturn(30000.0);

        userCustomer = createUser("Khách Hàng A", "customer@test.com", User.Role.USER);
        tokenCustomer = jwt.issue(userCustomer);

        adminUser = createUser("Admin Boss", "admin@test.com", User.Role.ADMIN);
        tokenAdmin = jwt.issue(adminUser);

        sampleAddress = new Address();
        sampleAddress.setUser(userCustomer);
        sampleAddress.setCustomerName("Khách Hàng A");
        sampleAddress.setPhone("0901234567");
        sampleAddress.setProvince("Hà Nội");
        sampleAddress.setDistrict("Cầu Giấy");
        sampleAddress.setWard("Dịch Vọng");
        sampleAddress.setDetailAddress("Số 10 Dịch Vọng Hậu");
        sampleAddress.setIsDefault(true);
        sampleAddress = addressRepository.saveAndFlush(sampleAddress);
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

    private Product createProduct(String name, double price, int stock) {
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

    private Long createOrderViaApi(String paymentMethod, Product p, int qty) throws Exception {
        Cart cart = cartRepository.findByUserId(userCustomer.getId()).orElseGet(() -> {
            Cart c = new Cart();
            c.setUser(userCustomer);
            return cartRepository.saveAndFlush(c);
        });

        CartItem item = new CartItem();
        item.setCart(cart);
        item.setProduct(p);
        item.setQuantity(qty);
        item.setNote("");
        cartItemRepository.saveAndFlush(item);

        OrderRequest req = new OrderRequest();
        req.setAddressId(sampleAddress.getId());
        req.setPaymentMethod(paymentMethod);
        req.setIsExpressShipping(false);
        req.setCustomerNote("Test note");

        MvcResult res = mvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + tokenCustomer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode root = json.readTree(res.getResponse().getContentAsString());
        return root.get("id").asLong();
    }

    // =========================================================================
    // 1. ORDER CREATION TESTS
    // =========================================================================

    @Test
    void test1_createCodOrder_pendingAndUnconfirmed_qrNull() throws Exception {
        Product p = createProduct("Áo thêu COD", 200000.0, 10);
        Long orderId = createOrderViaApi("COD", p, 1);

        Order order = orderRepository.findById(orderId).orElseThrow();
        assertThat(order.getStatus()).isEqualTo("PENDING");
        assertThat(order.getPaymentStatus()).isEqualTo(Order.PaymentStatus.UNCONFIRMED);
        assertThat(order.getQrCodeData()).isNull();
        assertThat(order.getPaymentMethod()).isEqualTo("COD");

        // Verify response contains canonical paymentStatus
        mvc.perform(get("/api/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + tokenCustomer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.paymentStatus").value("UNCONFIRMED"))
                .andExpect(jsonPath("$.qrCodeData").doesNotExist());
    }

    @Test
    void test2_createVietQrOrder_pendingAndUnconfirmed_qrExists() throws Exception {
        Product p = createProduct("Áo thêu VIETQR", 250000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        Order order = orderRepository.findById(orderId).orElseThrow();
        assertThat(order.getStatus()).isEqualTo("PENDING");
        assertThat(order.getPaymentStatus()).isEqualTo(Order.PaymentStatus.UNCONFIRMED);
        assertThat(order.getQrCodeData()).isNotNull();
        assertThat(order.getQrCodeData()).contains("vietqr.io");
        assertThat(order.getPaymentMethod()).isEqualTo("VIETQR");

        // Verify response
        mvc.perform(get("/api/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + tokenCustomer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.paymentStatus").value("UNCONFIRMED"))
                .andExpect(jsonPath("$.qrCodeData").isNotEmpty());
    }

    // =========================================================================
    // 2. PAYMENT CONFIRMATION ENDPOINT TESTS
    // =========================================================================

    @Test
    void test3_adminConfirmPayment_unconfirmedToPaid_success() throws Exception {
        Product p = createProduct("SP 1", 100000.0, 5);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        OrderPaymentStatusUpdateRequest req = new OrderPaymentStatusUpdateRequest();
        req.setPaymentStatus("PAID");

        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(orderId))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"))
                .andExpect(jsonPath("$.status").value("PENDING")); // fulfillment status unchanged

        Order order = orderRepository.findById(orderId).orElseThrow();
        assertThat(order.getPaymentStatus()).isEqualTo(Order.PaymentStatus.PAID);
        assertThat(order.getStatus()).isEqualTo("PENDING");
    }

    @Test
    void test4_adminConfirmPayment_unknownToPaid_success() throws Exception {
        Product p = createProduct("SP Legacy", 100000.0, 5);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        // Manually simulate a legacy order with UNKNOWN payment status
        Order order = orderRepository.findById(orderId).orElseThrow();
        order.setPaymentStatus(Order.PaymentStatus.UNKNOWN);
        orderRepository.saveAndFlush(order);

        OrderPaymentStatusUpdateRequest req = new OrderPaymentStatusUpdateRequest();
        req.setPaymentStatus("PAID");

        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        assertThat(orderRepository.findById(orderId).orElseThrow().getPaymentStatus())
                .isEqualTo(Order.PaymentStatus.PAID);
    }

    @Test
    void test5_adminConfirmPayment_paidToPaid_idempotent200() throws Exception {
        Product p = createProduct("SP Idempotent", 100000.0, 5);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        OrderPaymentStatusUpdateRequest req = new OrderPaymentStatusUpdateRequest();
        req.setPaymentStatus("PAID");

        // First confirm
        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        // Second confirm -> idempotent 200 OK
        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));
    }

    @Test
    void test6_confirmPayment_userRoleForbidden403() throws Exception {
        Product p = createProduct("SP 2", 100000.0, 5);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        OrderPaymentStatusUpdateRequest req = new OrderPaymentStatusUpdateRequest();
        req.setPaymentStatus("PAID");

        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenCustomer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    void test7_confirmPayment_anonymousUnauthorized401() throws Exception {
        OrderPaymentStatusUpdateRequest req = new OrderPaymentStatusUpdateRequest();
        req.setPaymentStatus("PAID");

        mvc.perform(put("/api/admin/orders/999/payment-status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void test8_confirmPayment_orderNotFound404() throws Exception {
        OrderPaymentStatusUpdateRequest req = new OrderPaymentStatusUpdateRequest();
        req.setPaymentStatus("PAID");

        mvc.perform(put("/api/admin/orders/999999/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ORDER_NOT_FOUND"));
    }

    @Test
    void test9_confirmPayment_targetUnconfirmedRejected() throws Exception {
        Product p = createProduct("SP 3", 100000.0, 5);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentStatus\":\"UNCONFIRMED\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PAYMENT_STATUS"));
    }

    @Test
    void test10_confirmPayment_targetUnknownRejected() throws Exception {
        Product p = createProduct("SP 4", 100000.0, 5);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentStatus\":\"UNKNOWN\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PAYMENT_STATUS"));
    }

    @Test
    void test11_confirmPayment_invalidArbitraryStringRejected() throws Exception {
        Product p = createProduct("SP 5", 100000.0, 5);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentStatus\":\"FOOBAR\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PAYMENT_STATUS"));
    }

    @Test
    void test12_confirmPayment_preservesStockAndFulfillmentStatus() throws Exception {
        Product p = createProduct("SP Stock Guard", 100000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 3); // stock deducted to 7

        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(7);

        OrderPaymentStatusUpdateRequest req = new OrderPaymentStatusUpdateRequest();
        req.setPaymentStatus("PAID");

        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk());

        // Stock must still be 7 (payment confirm does not touch stock)
        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(7);
        // Order status must still be PENDING
        assertThat(orderRepository.findById(orderId).orElseThrow().getStatus()).isEqualTo("PENDING");
    }

    @Test
    void test13_cancelledOrderCanBeConfirmedPaid() throws Exception {
        Product p = createProduct("SP Cancelled Pay", 100000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        // Cancel order while UNCONFIRMED
        mvc.perform(post("/api/orders/" + orderId + "/cancel")
                        .header("Authorization", "Bearer " + tokenCustomer))
                .andExpect(status().isOk());

        Order cancelled = orderRepository.findById(orderId).orElseThrow();
        assertThat(cancelled.getStatus()).isEqualTo("CANCELLED");
        assertThat(cancelled.getPaymentStatus()).isEqualTo(Order.PaymentStatus.UNCONFIRMED);

        // Admin later discovers bank transfer -> confirms PAID
        OrderPaymentStatusUpdateRequest req = new OrderPaymentStatusUpdateRequest();
        req.setPaymentStatus("PAID");

        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        Order order = orderRepository.findById(orderId).orElseThrow();
        assertThat(order.getStatus()).isEqualTo("CANCELLED");
        assertThat(order.getPaymentStatus()).isEqualTo(Order.PaymentStatus.PAID);
    }

    // =========================================================================
    // 3. VIETQR PROCESSING GATE TESTS
    // =========================================================================

    @Test
    void test14_vietQrUnconfirmed_pendingToProcessing_blockedPaymentRequired() throws Exception {
        Product p = createProduct("SP VQ Gate", 100000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("PROCESSING");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PAYMENT_REQUIRED"))
                .andExpect(jsonPath("$.message").value("Đơn hàng VietQR chưa được xác nhận thanh toán. Vui lòng xác nhận thanh toán trước khi chuyển sang Đang xử lý."));
    }

    @Test
    void test15_vietQrPaid_pendingToProcessing_success() throws Exception {
        Product p = createProduct("SP VQ Pass", 100000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        // Confirm payment
        OrderPaymentStatusUpdateRequest payReq = new OrderPaymentStatusUpdateRequest();
        payReq.setPaymentStatus("PAID");
        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(payReq)))
                .andExpect(status().isOk());

        // Now PENDING -> PROCESSING succeeds
        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("PROCESSING");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PROCESSING"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));
    }

    @Test
    void test16_codUnconfirmed_pendingToProcessing_allowed() throws Exception {
        Product p = createProduct("SP COD Gate", 100000.0, 10);
        Long orderId = createOrderViaApi("COD", p, 1);

        // COD does NOT require PAID to move to PROCESSING
        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("PROCESSING");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PROCESSING"))
                .andExpect(jsonPath("$.paymentStatus").value("UNCONFIRMED"));
    }

    @Test
    void test17_legacyUnknownInProcessing_canTransitionToShipping() throws Exception {
        Product p = createProduct("SP Legacy P", 100000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        // Manually simulate a legacy order at PROCESSING with paymentStatus UNKNOWN
        Order order = orderRepository.findById(orderId).orElseThrow();
        order.setStatus("PROCESSING");
        order.setPaymentStatus(Order.PaymentStatus.UNKNOWN);
        orderRepository.saveAndFlush(order);

        // PROCESSING -> SHIPPING must not be retroactively blocked
        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("SHIPPING");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SHIPPING"))
                .andExpect(jsonPath("$.paymentStatus").value("UNKNOWN"));
    }

    @Test
    void test18_legacyUnknownInShipping_canTransitionToCompleted() throws Exception {
        Product p = createProduct("SP Legacy S", 100000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 1);

        // Manually simulate a legacy order at SHIPPING with paymentStatus UNKNOWN
        Order order = orderRepository.findById(orderId).orElseThrow();
        order.setStatus("SHIPPING");
        order.setPaymentStatus(Order.PaymentStatus.UNKNOWN);
        orderRepository.saveAndFlush(order);

        // SHIPPING -> COMPLETED succeeds
        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("COMPLETED");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));
    }

    // =========================================================================
    // 4. CANCELLATION PAYMENT GUARDS
    // =========================================================================

    @Test
    void test19_customerCancelUnconfirmed_successAndRestock() throws Exception {
        Product p = createProduct("SP Cancel Ok", 100000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 2); // stock becomes 8

        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(8);

        mvc.perform(post("/api/orders/" + orderId + "/cancel")
                        .header("Authorization", "Bearer " + tokenCustomer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.paymentStatus").value("UNCONFIRMED"));

        // Stock restocked to 10
        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(10);
    }

    @Test
    void test20_customerCancelUnknown_blockedNoRestock() throws Exception {
        Product p = createProduct("SP Cancel Unknown", 100000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 2); // stock becomes 8

        // Manually set paymentStatus to UNKNOWN
        Order order = orderRepository.findById(orderId).orElseThrow();
        order.setPaymentStatus(Order.PaymentStatus.UNKNOWN);
        orderRepository.saveAndFlush(order);

        mvc.perform(post("/api/orders/" + orderId + "/cancel")
                        .header("Authorization", "Bearer " + tokenCustomer))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PAID_ORDER_CANNOT_CANCEL"));

        // Stock must remain 8 (not restocked)
        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(8);
    }

    @Test
    void test21_adminCancelPaidOrder_keepsPaidAndRestocksOnce() throws Exception {
        Product p = createProduct("SP Admin Cancel Paid", 100000.0, 10);
        Long orderId = createOrderViaApi("VIETQR", p, 2); // stock becomes 8

        // Admin confirms payment
        OrderPaymentStatusUpdateRequest payReq = new OrderPaymentStatusUpdateRequest();
        payReq.setPaymentStatus("PAID");
        mvc.perform(put("/api/admin/orders/" + orderId + "/payment-status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(payReq)))
                .andExpect(status().isOk());

        // Admin cancels order
        OrderStatusUpdateRequest cancelReq = new OrderStatusUpdateRequest();
        cancelReq.setStatus("CANCELLED");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(cancelReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        // Order has status CANCELLED and paymentStatus PAID
        Order updated = orderRepository.findById(orderId).orElseThrow();
        assertThat(updated.getStatus()).isEqualTo("CANCELLED");
        assertThat(updated.getPaymentStatus()).isEqualTo(Order.PaymentStatus.PAID);

        // Stock restocked exactly once
        assertThat(productRepository.findById(p.getId()).orElseThrow().getStock()).isEqualTo(10);
    }
}
