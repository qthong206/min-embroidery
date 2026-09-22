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
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:order-contract-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=true"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class OrderContractHardeningTests {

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
    private Address addressB;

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

        addressA = createAddress(userA, "User A", "0912345678", "Hà Nội", "Quận Hoàn Kiếm", "Phường Hàng Bông", "12 Hàng Bông");
        addressB = createAddress(userB, "User B", "0987654321", "TP. Hồ Chí Minh", "Quận 1", "Phường Bến Nghé", "34 Lê Lợi");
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

    private OrderRequest createOrderRequest(Long addressId, String paymentMethod) {
        OrderRequest req = new OrderRequest();
        req.setAddressId(addressId);
        req.setPaymentMethod(paymentMethod);
        req.setIsExpressShipping(false);
        req.setCustomerNote("Giao gio hanh chinh");
        return req;
    }

    // ── Payment method tests (1-5) ───────────────────────────────────────────

    @Test
    void test1_paymentMethod_COD_accepted() throws Exception {
        Product p = createProduct("Sản phẩm 1", 100000.0, 10);
        setupCartWithItem(userA, p, 1);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentMethod").value("COD"))
                .andExpect(jsonPath("$.status").value("PENDING"));
    }

    @Test
    void test2_paymentMethod_VIETQR_accepted() throws Exception {
        Product p = createProduct("Sản phẩm 2", 150000.0, 10);
        setupCartWithItem(userA, p, 1);

        OrderRequest req = createOrderRequest(addressA.getId(), "VIETQR");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentMethod").value("VIETQR"))
                .andExpect(jsonPath("$.qrCodeData").isNotEmpty());
    }

    @Test
    void test3_paymentMethod_lowercaseAndMixedCase_accepted_and_normalized() throws Exception {
        Product p1 = createProduct("Sản phẩm 3A", 100000.0, 10);
        setupCartWithItem(userA, p1, 1);

        // lowercase "cod"
        OrderRequest req1 = createOrderRequest(addressA.getId(), "cod");
        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentMethod").value("COD"));

        // mixed-case "VietQr"
        Product p2 = createProduct("Sản phẩm 3B", 100000.0, 10);
        setupCartWithItem(userA, p2, 1);

        OrderRequest req2 = createOrderRequest(addressA.getId(), "VietQr");
        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentMethod").value("VIETQR"));
    }

    @Test
    void test4_paymentMethod_CASH_rejected() throws Exception {
        Product p = createProduct("Sản phẩm 4", 100000.0, 10);
        setupCartWithItem(userA, p, 1);

        OrderRequest req = createOrderRequest(addressA.getId(), "CASH");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.paymentMethod").exists());
    }

    @Test
    void test5_paymentMethod_blank_rejected() throws Exception {
        Product p = createProduct("Sản phẩm 5", 100000.0, 10);
        setupCartWithItem(userA, p, 1);

        OrderRequest req = createOrderRequest(addressA.getId(), "   ");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.paymentMethod").exists());
    }

    // ── Status whitelist tests (6-11) ────────────────────────────────────────

    private Long createTestOrder(User user, Address address) throws Exception {
        Product p = createProduct("SP Test Order", 200000.0, 20);
        setupCartWithItem(user, p, 1);
        OrderRequest req = createOrderRequest(address.getId(), "COD");

        String res = mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        return json.readTree(res).get("id").asLong();
    }

    @Test
    void test6_status_allFiveRealStatusesAccepted_paidRejected() throws Exception {
        // PENDING -> default upon creation
        Long o1 = createTestOrder(userA, addressA);
        assertThat(orderRepository.findById(o1).orElseThrow().getStatus()).isEqualTo("PENDING");

        // PENDING -> PAID is now REJECTED as a fulfillment status
        Long o2 = createTestOrder(userA, addressA);
        OrderStatusUpdateRequest reqPaid = new OrderStatusUpdateRequest();
        reqPaid.setStatus("PAID");
        mvc.perform(put("/api/orders/" + o2 + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(reqPaid)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // PENDING -> PROCESSING
        Long o3 = createTestOrder(userA, addressA);
        updateOrderStatus(o3, "PROCESSING");

        // PENDING -> PROCESSING -> SHIPPING
        Long o4 = createTestOrder(userA, addressA);
        updateOrderStatus(o4, "PROCESSING");
        updateOrderStatus(o4, "SHIPPING");

        // PENDING -> PROCESSING -> SHIPPING -> COMPLETED
        Long o5 = createTestOrder(userA, addressA);
        updateOrderStatus(o5, "PROCESSING");
        updateOrderStatus(o5, "SHIPPING");
        updateOrderStatus(o5, "COMPLETED");

        // PENDING -> CANCELLED
        Long o6 = createTestOrder(userA, addressA);
        updateOrderStatus(o6, "CANCELLED");
    }

    private void updateOrderStatus(Long orderId, String status) throws Exception {
        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus(status);
        mvc.perform(put("/api/orders/" + orderId + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value(status));
    }

    @Test
    void test7_status_lowercase_accepted_and_normalized() throws Exception {
        Long orderId = createTestOrder(userA, addressA);

        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("processing");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PROCESSING"));
    }

    @Test
    void test8_status_FOOBAR_rejected() throws Exception {
        Long orderId = createTestOrder(userA, addressA);

        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("FOOBAR");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.status").exists());
    }

    @Test
    void test9_status_DELIVERED_rejected() throws Exception {
        Long orderId = createTestOrder(userA, addressA);

        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("DELIVERED");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.status").exists());
    }

    @Test
    void test10_status_CONFIRMED_rejected() throws Exception {
        Long orderId = createTestOrder(userA, addressA);

        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("CONFIRMED");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.status").exists());
    }

    @Test
    void test11_status_blank_rejected() throws Exception {
        Long orderId = createTestOrder(userA, addressA);

        OrderStatusUpdateRequest req = new OrderStatusUpdateRequest();
        req.setStatus("   ");

        mvc.perform(put("/api/orders/" + orderId + "/status")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.status").exists());
    }

    // ── Admin detail tests (12-17) ───────────────────────────────────────────

    @Test
    void test12_admin_detail_adminCanViewCustomerOrder() throws Exception {
        Long orderId = createTestOrder(userA, addressA);

        mvc.perform(get("/api/orders/" + orderId)
                .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(orderId))
                .andExpect(jsonPath("$.customerName").value("User A"));
    }

    @Test
    void test13_admin_detail_returnsFullOrderResponseAndItems() throws Exception {
        Long orderId = createTestOrder(userA, addressA);

        mvc.perform(get("/api/orders/" + orderId)
                .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(orderId))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.customerName").value("User A"))
                .andExpect(jsonPath("$.customerPhone").value("0912345678"))
                .andExpect(jsonPath("$.shippingAddress").isNotEmpty())
                .andExpect(jsonPath("$.paymentMethod").value("COD"))
                .andExpect(jsonPath("$.shippingFee").value(30000.0))
                .andExpect(jsonPath("$.totalAmount").value(230000.0))
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(jsonPath("$.items").isArray())
                .andExpect(jsonPath("$.items[0].productName").value("SP Test Order"))
                .andExpect(jsonPath("$.items[0].price").value(200000.0))
                .andExpect(jsonPath("$.items[0].quantity").value(1))
                .andExpect(jsonPath("$.items[0].subtotal").value(200000.0));
    }

    @Test
    void test14_admin_detail_userGets403Forbidden() throws Exception {
        Long orderId = createTestOrder(userA, addressA);

        mvc.perform(get("/api/orders/" + orderId)
                .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    void test15_admin_detail_anonymousGets401Unauthorized() throws Exception {
        Long orderId = createTestOrder(userA, addressA);

        mvc.perform(get("/api/orders/" + orderId))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void test16_admin_detail_nonexistentOrderReturnsStableError() throws Exception {
        mvc.perform(get("/api/orders/9999999")
                .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void test17_customerStatusEndpoint_stillEnforcesOwnership() throws Exception {
        Long orderIdOfUserA = createTestOrder(userA, addressA);

        // User B tries to view User A's order status -> blocked by ownership check -> 400 INVALID_REQUEST
        mvc.perform(get("/api/orders/" + orderIdOfUserA + "/status")
                .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        // User A views own order status -> 200 OK
        mvc.perform(get("/api/orders/" + orderIdOfUserA + "/status")
                .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(orderIdOfUserA))
                .andExpect(jsonPath("$.customerName").value("User A"));
    }
}
