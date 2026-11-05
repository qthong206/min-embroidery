package com.minembroidery.shop.order;

import com.minembroidery.shop.dto.GhtkTrackingResult;
import com.minembroidery.shop.dto.OrderRequest;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.exception.OrderException;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.service.*;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class OrderEmailHooksTests {
    private OrderRepository orders;
    private CartRepository carts;
    private CartItemRepository cartItems;
    private AddressRepository addresses;
    private UserRepository users;
    private ProductRepository products;
    private GhtkService ghtk;
    private OrderEmailService emails;
    private EntityManager entityManager;
    private OrderService service;

    @BeforeEach
    void setUp() {
        orders = mock(OrderRepository.class);
        carts = mock(CartRepository.class);
        cartItems = mock(CartItemRepository.class);
        addresses = mock(AddressRepository.class);
        users = mock(UserRepository.class);
        products = mock(ProductRepository.class);
        ghtk = mock(GhtkService.class);
        emails = mock(OrderEmailService.class);
        entityManager = mock(EntityManager.class);
        service = new OrderService(orders, carts, cartItems, addresses, users, products,
                ghtk, mock(VietQrService.class), emails, entityManager);
        when(orders.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void successfulOrderCreationQueuesExactlyOneCreatedEmailUsingPersistedOrder() {
        User user = user();
        Address address = address(user);
        Product product = product();
        Cart cart = new Cart();
        cart.setId(7L);
        cart.setUser(user);
        CartItem cartItem = new CartItem();
        cartItem.setCart(cart);
        cartItem.setProduct(product);
        cartItem.setQuantity(2);

        when(users.findById(1L)).thenReturn(Optional.of(user));
        when(carts.findByUserId(1L)).thenReturn(Optional.of(cart));
        when(cartItems.findByCartId(7L)).thenReturn(List.of(cartItem));
        when(addresses.findById(9L)).thenReturn(Optional.of(address));
        when(products.findByIdWithLock(3L)).thenReturn(Optional.of(product));
        when(products.deductStockIfAvailable(3L, 2)).thenReturn(1);
        when(ghtk.calculateFee(anyString(), nullable(String.class), anyString(), anyInt(), anyBoolean()))
                .thenReturn(30_000D);
        when(orders.save(any(Order.class))).thenAnswer(invocation -> {
            Order saved = invocation.getArgument(0);
            saved.setId(42L);
            return saved;
        });
        OrderRequest request = new OrderRequest();
        request.setAddressId(9L);
        request.setPaymentMethod("COD");

        assertThat(service.createOrder(1L, request).getId()).isEqualTo(42L);

        verify(emails).sendOrderCreated(argThat(order -> order.getId().equals(42L)
                && order.getItems().size() == 1));
        verifyNoMoreInteractions(emails);
    }

    @Test
    void failedBusinessOperationDoesNotQueueAnyEmail() {
        when(users.findById(1L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.createOrder(1L, new OrderRequest()))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(emails);
    }

    @Test
    void realStatusTransitionsQueueOneMatchingEmailAndSameStatusQueuesNone() {
        Order order = order("PENDING");
        when(orders.findByIdWithLock(42L)).thenReturn(Optional.of(order));

        service.updateStatus(42L, "PROCESSING");
        verify(emails).sendOrderProcessing(order);
        assertThat(order.getCompletedAt()).isNull();

        assertThatThrownBy(() -> service.updateStatus(42L, "PROCESSING"))
                .isInstanceOf(OrderException.class);
        verifyNoMoreInteractions(emails);
    }

    @Test
    void shippingCompletedAndCancelledTransitionsQueueTheirOwnEvents() {
        Order shipping = order("PROCESSING");
        when(orders.findByIdWithLock(1L)).thenReturn(Optional.of(shipping));
        service.updateStatus(1L, "SHIPPING");
        verify(emails).sendOrderShipping(shipping);

        Order completed = order("SHIPPING");
        when(orders.findByIdWithLock(2L)).thenReturn(Optional.of(completed));
        service.updateStatus(2L, "COMPLETED");
        verify(emails).sendOrderCompleted(completed);
        assertThat(completed.getCompletedAt()).isNotNull();

        var completedAt = completed.getCompletedAt();
        assertThatThrownBy(() -> service.updateStatus(2L, "COMPLETED"))
                .isInstanceOf(OrderException.class);
        assertThat(completed.getCompletedAt()).isEqualTo(completedAt);

        Order cancelled = order("PENDING");
        when(orders.findByIdWithLock(3L)).thenReturn(Optional.of(cancelled));
        service.updateStatus(3L, "CANCELLED");
        verify(emails).sendOrderCancelled(cancelled);
    }

    @Test
    void customerCancellationQueuesCancelledEventWithoutChangingPaymentTruth() {
        Order order = order("PENDING");
        order.setPaymentStatus(Order.PaymentStatus.UNCONFIRMED);
        when(orders.findByIdWithLock(42L)).thenReturn(Optional.of(order));

        service.cancelOwnedOrder(1L, 42L);

        verify(emails).sendOrderCancelled(order);
        assertThat(order.getPaymentStatus()).isEqualTo(Order.PaymentStatus.UNCONFIRMED);
    }

    @Test
    void trackingRefreshOnlyEmailsWhenItActuallyChangesFulfillmentAndNeverTouchesPayment() {
        Order unchanged = order("PROCESSING");
        unchanged.setTrackingCode("TRACK-1");
        when(orders.findByIdWithLock(1L)).thenReturn(Optional.of(unchanged));
        when(ghtk.trackShipment("TRACK-1")).thenReturn(new GhtkTrackingResult(
                "TRACK-1", "1", "Đang lấy hàng", Order.ShippingStatus.PICKING));
        service.refreshShipment(1L);
        verifyNoInteractions(emails);

        Order moving = order("PROCESSING");
        moving.setTrackingCode("TRACK-2");
        moving.setPaymentStatus(Order.PaymentStatus.PAID);
        when(orders.findByIdWithLock(2L)).thenReturn(Optional.of(moving));
        when(ghtk.trackShipment("TRACK-2")).thenReturn(new GhtkTrackingResult(
                "TRACK-2", "3", "Đang giao", Order.ShippingStatus.IN_TRANSIT));
        service.refreshShipment(2L);

        verify(emails).sendOrderShipping(moving);
        assertThat(moving.getPaymentStatus()).isEqualTo(Order.PaymentStatus.PAID);
    }

    @Test
    void deliveredTrackingSetsCompletionTimeOnceWithoutChangingPayment() {
        Order order = order("SHIPPING");
        order.setTrackingCode("TRACK-DELIVERED");
        order.setPaymentStatus(Order.PaymentStatus.UNCONFIRMED);
        when(orders.findByIdWithLock(42L)).thenReturn(Optional.of(order));
        when(ghtk.trackShipment("TRACK-DELIVERED")).thenReturn(new GhtkTrackingResult(
                "TRACK-DELIVERED", "5", "Đã giao", Order.ShippingStatus.DELIVERED));

        service.refreshShipment(42L);
        var completedAt = order.getCompletedAt();
        assertThat(order.getStatus()).isEqualTo("COMPLETED");
        assertThat(completedAt).isNotNull();
        assertThat(order.getPaymentStatus()).isEqualTo(Order.PaymentStatus.UNCONFIRMED);

        service.refreshShipment(42L);
        assertThat(order.getCompletedAt()).isEqualTo(completedAt);
        verify(emails, times(1)).sendOrderCompleted(order);
    }

    private static User user() {
        User user = new User();
        user.setId(1L);
        user.setFullName("Lan");
        user.setEmail("customer@example.test");
        return user;
    }

    private static Address address(User user) {
        Address address = new Address();
        address.setId(9L);
        address.setUser(user);
        address.setCustomerName("Lan");
        address.setPhone("0900000000");
        address.setProvince("Hà Nội");
        address.setDistrict("Hoàn Kiếm");
        address.setWard("Hàng Bông");
        address.setDetailAddress("12 Hàng Bông");
        return address;
    }

    private static Product product() {
        Product product = new Product();
        product.setId(3L);
        product.setName("Khăn thêu");
        product.setPrice(150_000D);
        product.setStock(10);
        product.setIsActive(true);
        product.setEnableDiscount(false);
        product.setTrongLuongRieng(200);
        return product;
    }

    private static Order order(String status) {
        Order order = new Order();
        order.setId(42L);
        order.setUser(user());
        order.setStatus(status);
        order.setPaymentMethod("COD");
        order.setPaymentStatus(Order.PaymentStatus.UNCONFIRMED);
        order.setItems(List.of());
        return order;
    }
}
