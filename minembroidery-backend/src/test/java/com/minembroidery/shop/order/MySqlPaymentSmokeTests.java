package com.minembroidery.shop.order;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.OrderRequest;
import com.minembroidery.shop.entity.Address;
import com.minembroidery.shop.entity.Cart;
import com.minembroidery.shop.entity.CartItem;
import com.minembroidery.shop.entity.Order;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.AddressRepository;
import com.minembroidery.shop.repository.CartItemRepository;
import com.minembroidery.shop.repository.CartRepository;
import com.minembroidery.shop.repository.OrderRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.transaction.AfterTransaction;
import org.springframework.test.context.transaction.BeforeTransaction;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Opt-in MySQL smoke. Every scenario runs in one rollback transaction. */
@EnabledIfEnvironmentVariable(named = "PAYMENT3_MYSQL_SMOKE", matches = "true")
@ActiveProfiles("auth-mvp")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@Transactional
class MySqlPaymentSmokeTests {
    private static final List<String> SNAPSHOT_TABLES = List.of(
            "users", "addresses", "products", "carts", "cart_items", "orders", "order_items");

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtk;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired AddressRepository addresses;
    @Autowired ProductRepository products;
    @Autowired CartRepository carts;
    @Autowired CartItemRepository cartItems;
    @Autowired OrderRepository orders;
    @Autowired MvpJwtService jwt;

    private Map<String, Long> beforeCounts;
    private User customer;
    private String customerToken;
    private String adminToken;
    private Address address;

    @DynamicPropertySource
    static void mysql(DynamicPropertyRegistry registry) {
        String database = required("PAYMENT3_MYSQL_DATABASE");
        boolean rehearsal = database.matches("min_embroidery_payment_rehearsal_[0-9]{8}_[0-9]{3}");
        boolean dev = database.equals("min_embroidery_dev")
                && "true".equals(System.getenv("PAYMENT3_MYSQL_ALLOW_DEV"));
        if (!rehearsal && !dev) throw new IllegalStateException("Refusing non-Payment3 database");
        registry.add("spring.datasource.url", () -> "jdbc:mysql://localhost:3306/" + database
                + "?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Ho_Chi_Minh");
        registry.add("spring.datasource.username", () -> System.getenv().getOrDefault("DB_USERNAME", "root"));
        registry.add("spring.datasource.password", () -> System.getenv().getOrDefault("DB_PASSWORD", ""));
        registry.add("spring.datasource.driver-class-name", () -> "com.mysql.cj.jdbc.Driver");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("spring.jpa.show-sql", () -> "false");
    }

    private static String required(String key) {
        String value = System.getenv(key);
        if (value == null || value.isBlank()) throw new IllegalStateException(key + " is required");
        return value;
    }

    @BeforeTransaction
    void snapshot() {
        beforeCounts = new LinkedHashMap<>();
        for (String table : SNAPSHOT_TABLES) {
            beforeCounts.put(table, jdbc.queryForObject("select count(*) from " + table, Long.class));
        }
    }

    @AfterTransaction
    void rollbackPreservedDatabase() {
        for (String table : SNAPSHOT_TABLES) {
            assertThat(jdbc.queryForObject("select count(*) from " + table, Long.class))
                    .as(table + " row count after rollback")
                    .isEqualTo(beforeCounts.get(table));
        }
    }

    @Test
    void migratedSchemaAndCanonicalPaymentFlowsWork() throws Exception {
        assertThat(jdbc.queryForObject("select count(*) from orders where status='CONFIRMED'", Long.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from orders where status='PROCESSING' and payment_status='UNKNOWN'", Long.class))
                .isPositive();
        when(ghtk.calculateFee(anyString(), any(), anyString(), anyInt(), anyBoolean())).thenReturn(30000.0);
        seedPrincipals();

        long cod = createOrder("COD", "Smoke COD");
        assertOrder(cod, "PENDING", "UNCONFIRMED", false);
        updateStatus(cod, "PROCESSING").andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("UNCONFIRMED"));

        long qr = createOrder("VIETQR", "Smoke QR");
        assertOrder(qr, "PENDING", "UNCONFIRMED", true);
        updateStatus(qr, "PROCESSING").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PAYMENT_REQUIRED"));
        confirmPaid(qr).andExpect(status().isOk());
        updateStatus(qr, "PROCESSING").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PROCESSING"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        long cancellable = createOrder("VIETQR", "Smoke Cancel");
        customerCancel(cancellable).andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("UNCONFIRMED"));
        confirmPaid(cancellable).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        long paid = createOrder("VIETQR", "Smoke Paid Guard");
        confirmPaid(paid).andExpect(status().isOk());
        customerCancel(paid).andExpect(status().isBadRequest());

        long unknown = createOrder("VIETQR", "Smoke Unknown Guard");
        Order unknownOrder = orders.findById(unknown).orElseThrow();
        unknownOrder.setPaymentStatus(Order.PaymentStatus.UNKNOWN);
        orders.saveAndFlush(unknownOrder);
        customerCancel(unknown).andExpect(status().isBadRequest());
    }

    private void seedPrincipals() {
        customer = user("payment-smoke-customer-" + UUID.randomUUID() + "@example.test", User.Role.USER);
        User admin = user("payment-smoke-admin-" + UUID.randomUUID() + "@example.test", User.Role.ADMIN);
        customerToken = jwt.issue(customer);
        adminToken = jwt.issue(admin);
        address = new Address();
        address.setUser(customer);
        address.setCustomerName("Payment Smoke");
        address.setPhone("0901234567");
        address.setProvince("Hà Nội");
        address.setDistrict("Cầu Giấy");
        address.setWard("Dịch Vọng");
        address.setDetailAddress("Payment smoke address");
        address.setIsDefault(true);
        address = addresses.saveAndFlush(address);
    }

    private User user(String email, User.Role role) {
        User user = new User();
        user.setFullName("Payment Smoke");
        user.setEmail(email);
        user.setRole(role);
        user.setAuthProvider(User.AuthProvider.LOCAL);
        user.setStatus(User.UserStatus.ACTIVE);
        user.setEmailVerifiedAt(LocalDateTime.now());
        return users.saveAndFlush(user);
    }

    private long createOrder(String method, String name) throws Exception {
        Product product = new Product();
        product.setName(name + " " + UUID.randomUUID());
        product.setPrice(100000.0);
        product.setStock(20);
        product.setIsActive(true);
        product.setEnableDiscount(false);
        product.setDiscountPercent(0.0);
        product.setTrongLuongRieng(200);
        product = products.saveAndFlush(product);
        Cart cart = carts.findByUserId(customer.getId()).orElseGet(() -> {
            Cart created = new Cart();
            created.setUser(customer);
            return carts.saveAndFlush(created);
        });
        CartItem item = new CartItem();
        item.setCart(cart);
        item.setProduct(product);
        item.setQuantity(1);
        item.setNote("");
        cartItems.saveAndFlush(item);
        OrderRequest request = new OrderRequest();
        request.setAddressId(address.getId());
        request.setPaymentMethod(method);
        request.setIsExpressShipping(false);
        request.setCustomerNote("Payment smoke");
        String body = mvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asLong();
    }

    private void assertOrder(long id, String fulfillment, String payment, boolean hasQr) {
        Order order = orders.findById(id).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(fulfillment);
        assertThat(order.getPaymentStatus().name()).isEqualTo(payment);
        assertThat(order.getQrCodeData() != null).isEqualTo(hasQr);
    }

    private org.springframework.test.web.servlet.ResultActions updateStatus(long id, String statusValue) throws Exception {
        return mvc.perform(put("/api/orders/" + id + "/status")
                .header("Authorization", "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"" + statusValue + "\"}"));
    }

    private org.springframework.test.web.servlet.ResultActions confirmPaid(long id) throws Exception {
        return mvc.perform(put("/api/admin/orders/" + id + "/payment-status")
                .header("Authorization", "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"paymentStatus\":\"PAID\"}"));
    }

    private org.springframework.test.web.servlet.ResultActions customerCancel(long id) throws Exception {
        return mvc.perform(post("/api/orders/" + id + "/cancel")
                .header("Authorization", "Bearer " + customerToken));
    }
}
