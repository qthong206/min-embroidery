package com.minembroidery.shop.order;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.OrderRequest;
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
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:order-inventory-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=true"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class OrderInventoryIntegrationTests {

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
    private String tokenA;
    private String tokenB;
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

        userA = createUser("User A", "usera@example.test");
        userB = createUser("User B", "userb@example.test");
        tokenA = jwt.issue(userA);
        tokenB = jwt.issue(userB);

        addressA = createAddress(userA, "User A", "0912345678", "Hà Nội", "Quận Hoàn Kiếm", "Phường Hàng Bông", "12 Hàng Bông");
        addressB = createAddress(userB, "User B", "0987654321", "TP. Hồ Chí Minh", "Quận 1", "Phường Bến Nghé", "34 Lê Lợi");
    }

    private User createUser(String name, String email) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(UUID.randomUUID() + email);
        u.setRole(User.Role.USER);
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

    private Product createProduct(String name, Double price, Integer stock, Boolean isActive) {
        Product p = new Product();
        p.setName(name);
        p.setPrice(price);
        p.setStock(stock);
        p.setIsActive(isActive);
        p.setEnableDiscount(false);
        p.setDiscountPercent(0.0);
        p.setTrongLuongRieng(200);
        return productRepository.saveAndFlush(p);
    }

    private Cart getOrCreateCart(User user) {
        return cartRepository.findByUserId(user.getId())
                .orElseGet(() -> {
                    Cart c = new Cart();
                    c.setUser(user);
                    return cartRepository.saveAndFlush(c);
                });
    }

    private CartItem addCartItem(Cart cart, Product product, int quantity) {
        CartItem item = new CartItem();
        item.setCart(cart);
        item.setProduct(product);
        item.setQuantity(quantity);
        item.setNote("Ghi chú thêu");
        return cartItemRepository.saveAndFlush(item);
    }

    private OrderRequest createOrderRequest(Long addressId, String paymentMethod) {
        OrderRequest req = new OrderRequest();
        req.setAddressId(addressId);
        req.setPaymentMethod(paymentMethod != null ? paymentMethod : "COD");
        req.setIsExpressShipping(false);
        req.setCustomerNote("Giao gio hanh chinh");
        return req;
    }

    @Test
    void order_withSufficientStock_succeedsAndCreatesOrder() throws Exception {
        Product product = createProduct("Khăn thêu hoa sen", 150000.0, 10, true);
        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product, 2);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.customerName").value("User A"))
                .andExpect(jsonPath("$.customerNote").value("Giao gio hanh chinh"))
                .andExpect(jsonPath("$.shippingFee").value(30000.0))
                .andExpect(jsonPath("$.totalAmount").value(330000.0))
                .andExpect(jsonPath("$.items[0].productId").value(product.getId()))
                .andExpect(jsonPath("$.items[0].quantity").value(2));

        assertThat(orderRepository.count()).isEqualTo(1);
        assertThat(orderRepository.findAll().getFirst().getCustomerNote()).isEqualTo("Giao gio hanh chinh");
    }

    @Test
    void order_stockIsDeducted_byExactQuantityOrdered() throws Exception {
        Product product = createProduct("Túi vải thêu", 200000.0, 10, true);
        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product, 3);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk());

        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getStock()).isEqualTo(7);
    }

    @Test
    void order_withExactStock_succeedsAndStockBecomesZero() throws Exception {
        Product product = createProduct("Áo dài thêu tay", 500000.0, 5, true);
        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product, 5);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk());

        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getStock()).isEqualTo(0);
    }

    @Test
    void order_withInsufficientStock_returns400OutOfStock() throws Exception {
        Product product = createProduct("Tranh thêu phong cảnh", 800000.0, 2, true);
        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product, 5);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OUT_OF_STOCK"))
                .andExpect(jsonPath("$.message").value("Số lượng yêu cầu vượt quá số lượng tồn kho khả dụng."));
    }

    @Test
    void order_withInactiveProduct_returns400ProductUnavailable() throws Exception {
        Product product = createProduct("Sản phẩm đã ngừng bán", 100000.0, 10, false);
        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product, 1);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_UNAVAILABLE"))
                .andExpect(jsonPath("$.message").value("Sản phẩm hiện không khả dụng để đặt hàng."));
    }

    @Test
    void order_failedOrder_leavesStockUnchanged() throws Exception {
        Product product = createProduct("Gối ôm thêu cúc", 150000.0, 2, true);
        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product, 5);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OUT_OF_STOCK"));

        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getStock()).isEqualTo(2);
        assertThat(orderRepository.count()).isEqualTo(0);
    }

    @Test
    void order_failedOrder_leavesCartItemsUnchanged() throws Exception {
        Product product = createProduct("Khăn trải bàn thêu sen", 300000.0, 2, true);
        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product, 5);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest());

        List<CartItem> items = cartItemRepository.findByCartId(cart.getId());
        assertThat(items).hasSize(1);
        assertThat(items.get(0).getQuantity()).isEqualTo(5);
    }

    @Test
    void order_successfulOrder_clearsCart() throws Exception {
        Product product = createProduct("Ví thêu hoa mai", 120000.0, 10, true);
        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product, 2);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk());

        List<CartItem> items = cartItemRepository.findByCartId(cart.getId());
        assertThat(items).isEmpty();
    }

    @Test
    void order_multiItemCart_withOneOutOfStock_rollsBackEntireTransaction() throws Exception {
        Product product1 = createProduct("Sản phẩm còn hàng", 100000.0, 10, true);
        Product product2 = createProduct("Sản phẩm thiếu hàng", 200000.0, 1, true);

        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product1, 2);
        addCartItem(cart, product2, 5);

        OrderRequest req = createOrderRequest(addressA.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OUT_OF_STOCK"));

        // Product 1 stock should remain 10 (not deducted to 8)
        Product p1 = productRepository.findById(product1.getId()).orElseThrow();
        assertThat(p1.getStock()).isEqualTo(10);

        // Product 2 stock should remain 1
        Product p2 = productRepository.findById(product2.getId()).orElseThrow();
        assertThat(p2.getStock()).isEqualTo(1);

        // Cart items remain intact
        List<CartItem> items = cartItemRepository.findByCartId(cart.getId());
        assertThat(items).hasSize(2);

        // No order created
        assertThat(orderRepository.count()).isEqualTo(0);
    }

    @Test
    void order_withAddressNotOwnedByUser_returns400InvalidRequest() throws Exception {
        Product product = createProduct("Tranh thêu tùng cúc", 400000.0, 10, true);
        Cart cart = getOrCreateCart(userA);
        addCartItem(cart, product, 1);

        // userA attempts to use addressB (owned by userB)
        OrderRequest req = createOrderRequest(addressB.getId(), "COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        // Product stock unchanged
        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getStock()).isEqualTo(10);

        // Cart unchanged
        assertThat(cartItemRepository.findByCartId(cart.getId())).hasSize(1);
    }

    @Test
    void order_concurrentOrders_preventOverselling() throws Exception {
        // Only 1 item in stock
        Product product = createProduct("Tranh thêu độc bản", 1000000.0, 1, true);

        // Both user A and user B have 1 item in cart
        Cart cartA = getOrCreateCart(userA);
        addCartItem(cartA, product, 1);

        Cart cartB = getOrCreateCart(userB);
        addCartItem(cartB, product, 1);

        OrderRequest reqA = createOrderRequest(addressA.getId(), "COD");
        OrderRequest reqB = createOrderRequest(addressB.getId(), "COD");

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch readyLatch = new CountDownLatch(2);
        CountDownLatch startLatch = new CountDownLatch(1);

        Callable<MvcResult> taskA = () -> {
            readyLatch.countDown();
            startLatch.await();
            return mvc.perform(post("/api/orders")
                    .header("Authorization", "Bearer " + tokenA)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(reqA))).andReturn();
        };

        Callable<MvcResult> taskB = () -> {
            readyLatch.countDown();
            startLatch.await();
            return mvc.perform(post("/api/orders")
                    .header("Authorization", "Bearer " + tokenB)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(reqB))).andReturn();
        };

        Future<MvcResult> futureA = executor.submit(taskA);
        Future<MvcResult> futureB = executor.submit(taskB);

        readyLatch.await(5, TimeUnit.SECONDS);
        startLatch.countDown();

        MvcResult resA = futureA.get(10, TimeUnit.SECONDS);
        MvcResult resB = futureB.get(10, TimeUnit.SECONDS);
        executor.shutdown();

        List<Integer> statuses = List.of(resA.getResponse().getStatus(), resB.getResponse().getStatus());
        assertThat(statuses).containsExactlyInAnyOrder(200, 400);

        // Verify that the 400 response has code OUT_OF_STOCK
        MvcResult failedRes = resA.getResponse().getStatus() == 400 ? resA : resB;
        assertThat(failedRes.getResponse().getContentAsString()).contains("OUT_OF_STOCK");

        // Stock must be exactly 0, NEVER negative
        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getStock()).isEqualTo(0);

        // Exactly 1 order was created
        assertThat(orderRepository.count()).isEqualTo(1);
    }
}
