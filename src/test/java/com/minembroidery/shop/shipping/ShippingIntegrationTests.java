package com.minembroidery.shop.shipping;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.OrderRequest;
import com.minembroidery.shop.dto.ShippingFeeRequest;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.exception.ShippingException;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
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
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:shipping-tests;MODE=MySQL;DB_CLOSE_DELAY=-1"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class ShippingIntegrationTests {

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

    private User user;
    private String token;
    private Address validAddress;
    private Product product;

    @BeforeEach
    void setup() {
        orderItemRepository.deleteAll();
        orderRepository.deleteAll();
        cartItemRepository.deleteAll();
        cartRepository.deleteAll();
        addressRepository.deleteAll();
        productRepository.deleteAll();
        userRepository.deleteAll();

        user = createUser("User Test", "user@shipping.test");
        token = jwt.issue(user);

        validAddress = createAddress(user, "User Test", "0901234567", "Hà Nội", "Quận Ba Đình", "Phường Điện Bàn", "1 Hoàng Diệu");
        product = createProduct("Khăn lụa thêu", 100000.0, 10, true);

        reset(ghtkService);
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
        p.setTrongLuongRieng(300);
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
        item.setNote("Ghi chú");
        return cartItemRepository.saveAndFlush(item);
    }

    /* ── POST /api/shipping/calculate ── */

    @Test
    void shippingCalculate_withValidProvinceDistrictWard_succeeds() throws Exception {
        when(ghtkService.calculateFee("Hà Nội", "Quận Cầu Giấy", "Phường Dịch Vọng", 500, false))
                .thenReturn(25000.0);

        ShippingFeeRequest req = new ShippingFeeRequest();
        req.setProvince("Hà Nội");
        req.setDistrict("Quận Cầu Giấy");
        req.setWard("Phường Dịch Vọng");
        req.setIsExpress(false);

        mvc.perform(post("/api/shipping/calculate")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fee").value(25000.0))
                .andExpect(jsonPath("$.deliveryType").value("Tiêu chuẩn"));

        verify(ghtkService).calculateFee("Hà Nội", "Quận Cầu Giấy", "Phường Dịch Vọng", 500, false);
    }

    @Test
    void shippingCalculate_withProvinceAndWard_noDistrict_succeeds() throws Exception {
        when(ghtkService.calculateFee("Đà Nẵng", null, "Phường Hải Châu I", 500, false))
                .thenReturn(30000.0);

        ShippingFeeRequest req = new ShippingFeeRequest();
        req.setProvince("Đà Nẵng");
        req.setDistrict(null);
        req.setWard("Phường Hải Châu I");
        req.setIsExpress(false);

        mvc.perform(post("/api/shipping/calculate")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fee").value(30000.0));

        verify(ghtkService).calculateFee("Đà Nẵng", null, "Phường Hải Châu I", 500, false);
    }

    @Test
    void shippingCalculate_missingProvince_returns400InvalidAddress() throws Exception {
        ShippingFeeRequest req = new ShippingFeeRequest();
        req.setProvince("");
        req.setDistrict("Quận Cầu Giấy");
        req.setWard("Phường Dịch Vọng");
        req.setIsExpress(false);

        mvc.perform(post("/api/shipping/calculate")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_ADDRESS"));

        verifyNoInteractions(ghtkService);
    }

    @Test
    void shippingCalculate_missingWard_returns400InvalidAddress() throws Exception {
        ShippingFeeRequest req = new ShippingFeeRequest();
        req.setProvince("Hà Nội");
        req.setDistrict("Quận Cầu Giấy");
        req.setWard("   ");
        req.setIsExpress(false);

        mvc.perform(post("/api/shipping/calculate")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_ADDRESS"));

        verifyNoInteractions(ghtkService);
    }

    @Test
    void shippingCalculate_providerFailure_returns503ShippingUnavailable() throws Exception {
        when(ghtkService.calculateFee(any(), any(), any(), anyInt(), anyBoolean()))
                .thenThrow(new ShippingException(503, "SHIPPING_UNAVAILABLE", "Dịch vụ tính phí vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau."));

        ShippingFeeRequest req = new ShippingFeeRequest();
        req.setProvince("Hà Nội");
        req.setDistrict("Quận Ba Đình");
        req.setWard("Phường Điện Bàn");
        req.setIsExpress(false);

        mvc.perform(post("/api/shipping/calculate")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("SHIPPING_UNAVAILABLE"))
                .andExpect(jsonPath("$.message").value("Dịch vụ tính phí vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau."));
    }

    /* ── ORDER CREATION & SHIPPING CONTRACT ── */

    @Test
    void orderCreation_passesProvinceDistrictAndWardFromAddress() throws Exception {
        when(ghtkService.calculateFee(eq("Hà Nội"), eq("Quận Ba Đình"), eq("Phường Điện Bàn"), anyInt(), eq(false)))
                .thenReturn(35000.0);

        Cart cart = getOrCreateCart(user);
        addCartItem(cart, product, 2);

        OrderRequest req = new OrderRequest();
        req.setAddressId(validAddress.getId());
        req.setPaymentMethod("COD");
        req.setIsExpressShipping(false);

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shippingFee").value(35000.0))
                .andExpect(jsonPath("$.totalAmount").value(235000.0)); // 2 * 100000 + 35000

        ArgumentCaptor<String> provCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> distCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> wardCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Integer> weightCaptor = ArgumentCaptor.forClass(Integer.class);
        ArgumentCaptor<Boolean> expressCaptor = ArgumentCaptor.forClass(Boolean.class);

        verify(ghtkService).calculateFee(provCaptor.capture(), distCaptor.capture(), wardCaptor.capture(), weightCaptor.capture(), expressCaptor.capture());

        assertThat(provCaptor.getValue()).isEqualTo("Hà Nội");
        assertThat(distCaptor.getValue()).isEqualTo("Quận Ba Đình");
        assertThat(wardCaptor.getValue()).isEqualTo("Phường Điện Bàn");
        assertThat(weightCaptor.getValue()).isEqualTo(600); // 2 items * 300g
        assertThat(expressCaptor.getValue()).isFalse();
    }

    @Test
    void orderCreation_withAddressMissingDistrict_succeeds() throws Exception {
        Address noDistrictAddress = createAddress(user, "User No Dist", "0901234567", "Đà Nẵng", null, "Phường Hải Châu I", "1 Lê Duẩn");
        when(ghtkService.calculateFee(eq("Đà Nẵng"), isNull(), eq("Phường Hải Châu I"), anyInt(), eq(false)))
                .thenReturn(28000.0);

        Cart cart = getOrCreateCart(user);
        addCartItem(cart, product, 1);

        OrderRequest req = new OrderRequest();
        req.setAddressId(noDistrictAddress.getId());
        req.setPaymentMethod("COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shippingFee").value(28000.0))
                .andExpect(jsonPath("$.totalAmount").value(128000.0));

        verify(ghtkService).calculateFee(eq("Đà Nẵng"), isNull(), eq("Phường Hải Châu I"), anyInt(), eq(false));
    }

    @Test
    void orderCreation_withAddressMissingWard_returns400InvalidAddress() throws Exception {
        Address noWardAddress = createAddress(user, "User No Ward", "0901234567", "Hà Nội", "Quận Ba Đình", "   ", "1 Hoàng Diệu");

        Cart cart = getOrCreateCart(user);
        addCartItem(cart, product, 1);

        OrderRequest req = new OrderRequest();
        req.setAddressId(noWardAddress.getId());
        req.setPaymentMethod("COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_ADDRESS"));

        verifyNoInteractions(ghtkService);
    }

    @Test
    void orderCreation_withAddressMissingProvince_returns400InvalidAddress() throws Exception {
        Address noProvAddress = createAddress(user, "User No Prov", "0901234567", "   ", "Quận Ba Đình", "Phường Điện Bàn", "1 Hoàng Diệu");

        Cart cart = getOrCreateCart(user);
        addCartItem(cart, product, 1);

        OrderRequest req = new OrderRequest();
        req.setAddressId(noProvAddress.getId());
        req.setPaymentMethod("COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_ADDRESS"));

        verifyNoInteractions(ghtkService);
    }

    @Test
    void orderCreation_ghtkFailure_returns503AndLeavesInventoryCartUntouched() throws Exception {
        when(ghtkService.calculateFee(any(), any(), any(), anyInt(), anyBoolean()))
                .thenThrow(new ShippingException(503, "SHIPPING_UNAVAILABLE", "Dịch vụ tính phí vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau."));

        Cart cart = getOrCreateCart(user);
        addCartItem(cart, product, 2);

        OrderRequest req = new OrderRequest();
        req.setAddressId(validAddress.getId());
        req.setPaymentMethod("COD");

        mvc.perform(post("/api/orders")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(req)))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("SHIPPING_UNAVAILABLE"))
                .andExpect(jsonPath("$.message").value("Dịch vụ tính phí vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau."));

        // Product stock must remain unchanged (10)
        Product reloaded = productRepository.findById(product.getId()).orElseThrow();
        assertThat(reloaded.getStock()).isEqualTo(10);

        // Cart items must remain in cart
        List<CartItem> items = cartItemRepository.findByCartId(cart.getId());
        assertThat(items).hasSize(1);
        assertThat(items.get(0).getQuantity()).isEqualTo(2);

        // No order created
        assertThat(orderRepository.count()).isEqualTo(0);
    }
}
