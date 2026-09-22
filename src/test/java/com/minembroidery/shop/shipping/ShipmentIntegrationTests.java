package com.minembroidery.shop.shipping;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.GhtkShipmentRequest;
import com.minembroidery.shop.dto.GhtkShipmentResult;
import com.minembroidery.shop.dto.GhtkTrackingResult;
import com.minembroidery.shop.dto.OrderRequest;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.exception.ShippingException;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:shipment-integration-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc
class ShipmentIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtk;

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired ProductRepository products;
    @Autowired CartRepository carts;
    @Autowired CartItemRepository cartItems;
    @Autowired AddressRepository addresses;
    @Autowired OrderRepository orders;
    @Autowired OrderItemRepository orderItems;
    @Autowired MvpJwtService jwt;
    @Autowired ObjectMapper json;

    private User customer;
    private String customerToken;
    private String adminToken;
    private Address address;

    @BeforeEach
    void setUp() {
        orderItems.deleteAll();
        orders.deleteAll();
        cartItems.deleteAll();
        carts.deleteAll();
        addresses.deleteAll();
        products.deleteAll();
        users.deleteAll();
        Mockito.reset(ghtk);
        when(ghtk.calculateFee(anyString(), any(), anyString(), anyInt(), anyBoolean())).thenReturn(30000.0);

        customer = user("Khách A", "customer", User.Role.USER);
        customerToken = jwt.issue(customer);
        adminToken = jwt.issue(user("Admin", "admin", User.Role.ADMIN));

        address = new Address();
        address.setUser(customer);
        address.setCustomerName("Khách A");
        address.setPhone("0901234567");
        address.setDetailAddress("12 Nguyễn Trãi");
        address.setWard("Bến Nghé");
        address.setDistrict("Quận 1");
        address.setProvince("Hồ Chí Minh");
        address.setIsDefault(true);
        address = addresses.saveAndFlush(address);
    }

    @Test
    void createShipment_usesDatabaseOrderData_andDoesNotAdvanceFulfillmentOrPayment() throws Exception {
        Long id = order("COD", 2);
        setStatus(id, "PROCESSING");
        when(ghtk.createShipment(any())).thenReturn(new GhtkShipmentResult(
                "S123.TEST", "2", "Đã tiếp nhận", Order.ShippingStatus.CREATED));
        ArgumentCaptor<GhtkShipmentRequest> request = ArgumentCaptor.forClass(GhtkShipmentRequest.class);

        mvc.perform(post("/api/admin/orders/{id}/shipment", id).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trackingCode").value("S123.TEST"))
                .andExpect(jsonPath("$.shippingProvider").value("GHTK"))
                .andExpect(jsonPath("$.shippingStatus").value("CREATED"))
                .andExpect(jsonPath("$.status").value("PROCESSING"))
                .andExpect(jsonPath("$.paymentStatus").value("UNCONFIRMED"));

        verify(ghtk).createShipment(request.capture());
        assertThat(request.getValue().order().recipientName()).isEqualTo("Khách A");
        assertThat(request.getValue().order().address()).isEqualTo("12 Nguyễn Trãi");
        assertThat(request.getValue().order().district()).isEqualTo("Quận 1");
        assertThat(request.getValue().order().codAmount()).isEqualTo(230000L);
        assertThat(request.getValue().order().declaredValue()).isEqualTo(200000L);
        assertThat(request.getValue().products()).singleElement().satisfies(item -> {
            assertThat(item.name()).isEqualTo("Áo thêu test");
            assertThat(item.quantity()).isEqualTo(2);
            assertThat(item.weight()).isEqualTo(0.2);
        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"PENDING", "CANCELLED", "COMPLETED", "SHIPPING"})
    void createShipment_onlyProcessingIsAllowed(String status) throws Exception {
        Long id = order("COD", 1);
        setStatus(id, status);
        mvc.perform(post("/api/admin/orders/{id}/shipment", id).header("Authorization", bearer(adminToken)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SHIPMENT_NOT_ALLOWED"));
        verify(ghtk, never()).createShipment(any());
    }

    @Test
    void duplicateCreate_isStableConflict_andDoesNotCallProvider() throws Exception {
        Long id = shipmentOrder("PROCESSING", Order.ShippingStatus.CREATED, Order.PaymentStatus.UNCONFIRMED);
        mvc.perform(post("/api/admin/orders/{id}/shipment", id).header("Authorization", bearer(adminToken)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SHIPMENT_ALREADY_EXISTS"));
        verify(ghtk, never()).createShipment(any());
    }

    @Test
    void createProviderFailure_doesNotMutateOrder() throws Exception {
        Long id = order("COD", 1);
        setStatus(id, "PROCESSING");
        when(ghtk.createShipment(any())).thenThrow(new ShippingException(503, "SHIPPING_UNAVAILABLE", "Tạm lỗi"));

        mvc.perform(post("/api/admin/orders/{id}/shipment", id).header("Authorization", bearer(adminToken)))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("SHIPPING_UNAVAILABLE"));

        Order unchanged = orders.findById(id).orElseThrow();
        assertThat(unchanged.getTrackingCode()).isNull();
        assertThat(unchanged.getShippingStatus()).isNull();
        assertThat(unchanged.getStatus()).isEqualTo("PROCESSING");
    }

    @Test
    void refreshInTransit_advancesProcessingToShipping_withoutChangingPayment() throws Exception {
        Long id = shipmentOrder("PROCESSING", Order.ShippingStatus.CREATED, Order.PaymentStatus.PAID);
        when(ghtk.trackShipment("S123.TEST")).thenReturn(new GhtkTrackingResult(
                "S123.TEST", "4", "Đang giao hàng", Order.ShippingStatus.IN_TRANSIT));

        mvc.perform(post("/api/admin/orders/{id}/shipment/refresh", id).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shippingStatus").value("IN_TRANSIT"))
                .andExpect(jsonPath("$.status").value("SHIPPING"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));
    }

    @Test
    void refreshDelivered_advancesOnlyShippingToCompleted() throws Exception {
        Long id = shipmentOrder("SHIPPING", Order.ShippingStatus.IN_TRANSIT, Order.PaymentStatus.UNCONFIRMED);
        when(ghtk.trackShipment("S123.TEST")).thenReturn(new GhtkTrackingResult(
                "S123.TEST", "5", "Đã giao", Order.ShippingStatus.DELIVERED));

        mvc.perform(post("/api/admin/orders/{id}/shipment/refresh", id).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.paymentStatus").value("UNCONFIRMED"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"FAILED", "CANCELLED", "UNKNOWN"})
    void refreshNonProgressStatus_recordsShipmentButDoesNotCancelCommerceOrder(String shippingStatus) throws Exception {
        Long id = shipmentOrder("PROCESSING", Order.ShippingStatus.CREATED, Order.PaymentStatus.UNKNOWN);
        Order.ShippingStatus normalized = Order.ShippingStatus.valueOf(shippingStatus);
        when(ghtk.trackShipment("S123.TEST")).thenReturn(new GhtkTrackingResult(
                "S123.TEST", "999", "Provider status", normalized));

        mvc.perform(post("/api/admin/orders/{id}/shipment/refresh", id).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shippingStatus").value(shippingStatus))
                .andExpect(jsonPath("$.status").value("PROCESSING"))
                .andExpect(jsonPath("$.paymentStatus").value("UNKNOWN"));
    }

    @Test
    void refreshProviderFailure_preservesExistingShipmentAndOrderState() throws Exception {
        Long id = shipmentOrder("PROCESSING", Order.ShippingStatus.CREATED, Order.PaymentStatus.UNCONFIRMED);
        when(ghtk.trackShipment("S123.TEST")).thenThrow(new ShippingException(503, "SHIPPING_UNAVAILABLE", "Tạm lỗi"));

        mvc.perform(post("/api/admin/orders/{id}/shipment/refresh", id).header("Authorization", bearer(adminToken)))
                .andExpect(status().isServiceUnavailable());
        Order unchanged = orders.findById(id).orElseThrow();
        assertThat(unchanged.getShippingStatus()).isEqualTo(Order.ShippingStatus.CREATED);
        assertThat(unchanged.getStatus()).isEqualTo("PROCESSING");
    }

    @Test
    void customerCanReadOnlyOwnShipment() throws Exception {
        Long id = shipmentOrder("SHIPPING", Order.ShippingStatus.IN_TRANSIT, Order.PaymentStatus.UNCONFIRMED);
        User other = user("Khách B", "other", User.Role.USER);

        mvc.perform(get("/api/orders/{id}/shipment", id).header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trackingCode").value("S123.TEST"));
        mvc.perform(get("/api/orders/{id}/shipment", id).header("Authorization", bearer(jwt.issue(other))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ORDER_NOT_FOUND"));
    }

    @Test
    void shipmentMutation_isAdminOnly() throws Exception {
        Long id = order("COD", 1);
        setStatus(id, "PROCESSING");
        mvc.perform(post("/api/admin/orders/{id}/shipment", id).header("Authorization", bearer(customerToken)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/orders/{id}/shipment", id))
                .andExpect(status().isUnauthorized());
        verify(ghtk, never()).createShipment(any());
    }

    private User user(String name, String prefix, User.Role role) {
        User user = new User();
        user.setFullName(name);
        user.setEmail(prefix + "+" + UUID.randomUUID() + "@test.local");
        user.setRole(role);
        user.setAuthProvider(User.AuthProvider.LOCAL);
        user.setStatus(User.UserStatus.ACTIVE);
        user.setEmailVerifiedAt(LocalDateTime.now());
        return users.saveAndFlush(user);
    }

    private Long order(String paymentMethod, int quantity) throws Exception {
        Product product = new Product();
        product.setName("Áo thêu test");
        product.setPrice(100000.0);
        product.setStock(20);
        product.setIsActive(true);
        product.setEnableDiscount(false);
        product.setDiscountPercent(0.0);
        product.setTrongLuongRieng(200);
        product = products.saveAndFlush(product);

        Cart cart = new Cart();
        cart.setUser(customer);
        cart = carts.saveAndFlush(cart);
        CartItem cartItem = new CartItem();
        cartItem.setCart(cart);
        cartItem.setProduct(product);
        cartItem.setQuantity(quantity);
        cartItems.saveAndFlush(cartItem);

        OrderRequest request = new OrderRequest();
        request.setAddressId(address.getId());
        request.setPaymentMethod(paymentMethod);
        request.setIsExpressShipping(false);
        String body = mvc.perform(post("/api/orders")
                        .header("Authorization", bearer(customerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode result = json.readTree(body);
        return result.get("id").asLong();
    }

    private Long shipmentOrder(String status, Order.ShippingStatus shippingStatus, Order.PaymentStatus paymentStatus) throws Exception {
        Long id = order("COD", 1);
        Order order = orders.findById(id).orElseThrow();
        order.setStatus(status);
        order.setPaymentStatus(paymentStatus);
        order.setShippingProvider("GHTK");
        order.setTrackingCode("S123.TEST");
        order.setShippingStatus(shippingStatus);
        order.setShippingStatusDescription("Initial");
        order.setShipmentCreatedAt(LocalDateTime.now().minusMinutes(10));
        order.setShippingLastSyncedAt(LocalDateTime.now().minusMinutes(5));
        orders.saveAndFlush(order);
        return id;
    }

    private void setStatus(Long id, String status) {
        Order order = orders.findById(id).orElseThrow();
        order.setStatus(status);
        orders.saveAndFlush(order);
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
