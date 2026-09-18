package com.minembroidery.shop.cart;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.CartItemRequest;
import com.minembroidery.shop.dto.CartItemUpdateRequest;
import com.minembroidery.shop.entity.Cart;
import com.minembroidery.shop.entity.CartItem;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.CartItemRepository;
import com.minembroidery.shop.repository.CartRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.MvpJwtService;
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
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:cart-tests;MODE=MySQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class CartIntegrationTests {

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired ProductRepository products;
    @Autowired CartRepository carts;
    @Autowired CartItemRepository cartItems;
    @Autowired MvpJwtService jwt;
    @Autowired ObjectMapper json;

    private User userA;
    private User userB;
    private String tokenA;
    private String tokenB;
    private Product product1;
    private Product product2;
    private Product limitedStockProduct;
    private Product inactiveProduct;
    private Cart cartA;
    private CartItem itemA1;

    @BeforeEach
    void setup() {
        cartItems.deleteAll();
        carts.deleteAll();
        products.deleteAll();
        users.deleteAll();

        userA = createUser("User A", "usera@example.test");
        userB = createUser("User B", "userb@example.test");
        tokenA = jwt.issue(userA);
        tokenB = jwt.issue(userB);

        product1 = createProduct("Khăn thêu hoa sen", 120000.0, false, 0.0, 50, true);
        product2 = createProduct("Áo thêu rồng", 200000.0, true, 10.0, 50, true);
        limitedStockProduct = createProduct("Tranh thêu tay giới hạn", 500000.0, false, 0.0, 5, true);
        inactiveProduct = createProduct("Sản phẩm đã ngừng bán", 80000.0, false, 0.0, 20, false);

        cartA = new Cart();
        cartA.setUser(userA);
        cartA = carts.saveAndFlush(cartA);

        itemA1 = new CartItem();
        itemA1.setCart(cartA);
        itemA1.setProduct(product1);
        itemA1.setQuantity(1);
        itemA1 = cartItems.saveAndFlush(itemA1);
    }

    private User createUser(String name, String email) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(UUID.randomUUID() + email);
        u.setRole(User.Role.USER);
        u.setAuthProvider(User.AuthProvider.LOCAL);
        u.setStatus(User.UserStatus.ACTIVE);
        u.setEmailVerifiedAt(LocalDateTime.now());
        return users.saveAndFlush(u);
    }

    private Product createProduct(String name, Double price, boolean enableDiscount, Double discountPercent, int stock, boolean isActive) {
        Product p = new Product();
        p.setName(name);
        p.setPrice(price);
        p.setStock(stock);
        p.setEnableDiscount(enableDiscount);
        p.setDiscountPercent(discountPercent);
        p.setIsActive(isActive);
        return products.saveAndFlush(p);
    }

    /* ── ADD TO CART (POST /api/cart/items) ── */

    @Test
    void addItemWithinStockSucceeds() throws Exception {
        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(limitedStockProduct.getId(), 3))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cartId").value(cartA.getId()))
                .andExpect(jsonPath("$.items[1].productId").value(limitedStockProduct.getId()))
                .andExpect(jsonPath("$.items[1].quantity").value(3))
                .andExpect(jsonPath("$.items[1].subtotal").value(1500000.0));
    }

    @Test
    void addItemExactlyAtStockSucceeds() throws Exception {
        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(limitedStockProduct.getId(), 5))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[1].productId").value(limitedStockProduct.getId()))
                .andExpect(jsonPath("$.items[1].quantity").value(5));
    }

    @Test
    void addItemAboveStockFails() throws Exception {
        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(limitedStockProduct.getId(), 6))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OUT_OF_STOCK"))
                .andExpect(jsonPath("$.message").value("Số lượng yêu cầu vượt quá số lượng tồn kho khả dụng."));
    }

    @Test
    void addItemCumulativeQuantityAboveStockFails() throws Exception {
        // First add 3 items (stock is 5)
        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(limitedStockProduct.getId(), 3))))
                .andExpect(status().isOk());

        // Now add 3 more: cumulative would be 6 > 5 -> must fail
        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(limitedStockProduct.getId(), 3))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OUT_OF_STOCK"));
    }

    @Test
    void addItemCumulativeQuantityExactlyAtStockSucceeds() throws Exception {
        // First add 3 items
        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(limitedStockProduct.getId(), 3))))
                .andExpect(status().isOk());

        // Now add 2 more: cumulative is 5 == 5 -> must succeed
        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(limitedStockProduct.getId(), 2))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[1].quantity").value(5));
    }

    @Test
    void addItemInactiveProductFails() throws Exception {
        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(inactiveProduct.getId(), 1))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_UNAVAILABLE"))
                .andExpect(jsonPath("$.message").value("Sản phẩm hiện không khả dụng để đặt hàng."));
    }

    @Test
    void addItemZeroOrNegativeQuantityFailsValidation() throws Exception {
        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(product1.getId(), 0))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mvc.perform(post("/api/cart/items")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemRequest(product1.getId(), -2))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    /* ── UPDATE CART ITEM (PUT /api/cart/items/{itemId}) ── */

    @Test
    void updateQuantityWithValidBodyUpdatesQuantityAndRecalculatesTotals() throws Exception {
        mvc.perform(put("/api/cart/items/" + itemA1.getId())
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemUpdateRequest(3))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cartId").value(cartA.getId()))
                .andExpect(jsonPath("$.items[0].id").value(itemA1.getId()))
                .andExpect(jsonPath("$.items[0].quantity").value(3))
                .andExpect(jsonPath("$.items[0].subtotal").value(360000.0))
                .andExpect(jsonPath("$.totalAmount").value(360000.0));
    }

    @Test
    void updateQuantityExactlyAtStockSucceeds() throws Exception {
        CartItem limitedItem = new CartItem();
        limitedItem.setCart(cartA);
        limitedItem.setProduct(limitedStockProduct);
        limitedItem.setQuantity(1);
        limitedItem = cartItems.saveAndFlush(limitedItem);

        mvc.perform(put("/api/cart/items/" + limitedItem.getId())
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemUpdateRequest(5))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[1].quantity").value(5))
                .andExpect(jsonPath("$.items[1].subtotal").value(2500000.0));
    }

    @Test
    void updateQuantityAboveStockFails() throws Exception {
        CartItem limitedItem = new CartItem();
        limitedItem.setCart(cartA);
        limitedItem.setProduct(limitedStockProduct);
        limitedItem.setQuantity(1);
        limitedItem = cartItems.saveAndFlush(limitedItem);

        mvc.perform(put("/api/cart/items/" + limitedItem.getId())
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemUpdateRequest(6))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OUT_OF_STOCK"))
                .andExpect(jsonPath("$.message").value("Số lượng yêu cầu vượt quá số lượng tồn kho khả dụng."));
    }

    @Test
    void updateQuantityInactiveProductFails() throws Exception {
        CartItem inactiveItem = new CartItem();
        inactiveItem.setCart(cartA);
        inactiveItem.setProduct(inactiveProduct);
        inactiveItem.setQuantity(1);
        inactiveItem = cartItems.saveAndFlush(inactiveItem);

        mvc.perform(put("/api/cart/items/" + inactiveItem.getId())
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemUpdateRequest(2))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PRODUCT_UNAVAILABLE"))
                .andExpect(jsonPath("$.message").value("Sản phẩm hiện không khả dụng để đặt hàng."));
    }

    @Test
    void updateQuantityWithDiscountedProductCalculatesEffectivePrice() throws Exception {
        CartItem itemA2 = new CartItem();
        itemA2.setCart(cartA);
        itemA2.setProduct(product2);
        itemA2.setQuantity(1);
        itemA2 = cartItems.saveAndFlush(itemA2);

        mvc.perform(put("/api/cart/items/" + itemA2.getId())
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemUpdateRequest(2))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[1].quantity").value(2))
                .andExpect(jsonPath("$.items[1].productPrice").value(180000.0))
                .andExpect(jsonPath("$.items[1].subtotal").value(360000.0))
                .andExpect(jsonPath("$.totalAmount").value(120000.0 + 360000.0));
    }

    @Test
    void updateQuantityZeroOrNegativeReturnsValidationError() throws Exception {
        mvc.perform(put("/api/cart/items/" + itemA1.getId())
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"quantity\": 0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.quantity").exists());

        mvc.perform(put("/api/cart/items/" + itemA1.getId())
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"quantity\": -5}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.quantity").exists());
    }

    @Test
    void updateQuantityNullOrMissingReturnsValidationError() throws Exception {
        mvc.perform(put("/api/cart/items/" + itemA1.getId())
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"quantity\": null}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mvc.perform(put("/api/cart/items/" + itemA1.getId())
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void updateQuantityWithoutAuthenticationReturnsUnauthenticated() throws Exception {
        mvc.perform(put("/api/cart/items/" + itemA1.getId())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemUpdateRequest(2))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void updateQuantityItemOfOtherUserReturnsInvalidRequest() throws Exception {
        mvc.perform(put("/api/cart/items/" + itemA1.getId())
                .header("Authorization", "Bearer " + tokenB)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemUpdateRequest(2))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void updateQuantityNonExistentItemReturnsInvalidRequest() throws Exception {
        mvc.perform(put("/api/cart/items/999999")
                .header("Authorization", "Bearer " + tokenA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new CartItemUpdateRequest(2))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }
}
