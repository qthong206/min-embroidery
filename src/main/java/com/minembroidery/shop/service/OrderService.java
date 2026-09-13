package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.*;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final AddressRepository addressRepository;
    private final UserRepository userRepository;
    private final GhtkService ghtkService;
    private final VietQrService vietQrService;

    public OrderService(OrderRepository orderRepository, CartRepository cartRepository,
                        CartItemRepository cartItemRepository, AddressRepository addressRepository,
                        UserRepository userRepository, GhtkService ghtkService, VietQrService vietQrService) {
        this.orderRepository = orderRepository;
        this.cartRepository = cartRepository;
        this.cartItemRepository = cartItemRepository;
        this.addressRepository = addressRepository;
        this.userRepository = userRepository;
        this.ghtkService = ghtkService;
        this.vietQrService = vietQrService;
    }

    @Transactional
    public OrderResponse createOrder(Long userId, OrderRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy user"));

        Cart cart = cartRepository.findByUserId(userId)
                .orElseThrow(() -> new IllegalArgumentException("Giỏ hàng trống"));

        List<CartItem> cartItems = cartItemRepository.findByCartId(cart.getId());
        if (cartItems.isEmpty()) {
            throw new IllegalArgumentException("Giỏ hàng đang trống, không thể đặt hàng");
        }

        Address address = addressRepository.findById(request.getAddressId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy địa chỉ"));
        if (!address.getUser().getId().equals(userId)) {
            throw new IllegalArgumentException("Địa chỉ không thuộc về bạn");
        }

        boolean isExpress = Boolean.TRUE.equals(request.getIsExpressShipping());

        // Tính tổng khối lượng đơn hàng (gram)
        int totalWeight = cartItems.stream()
                .mapToInt(item -> {
                    Product p = item.getProduct();
                    int unitWeight = p.getTrongLuongRieng() != null ? p.getTrongLuongRieng()
                            : (p.getCategory() != null && p.getCategory().getTrongLuongMacDinh() != null
                            ? p.getCategory().getTrongLuongMacDinh() : 500);
                    return unitWeight * item.getQuantity();
                })
                .sum();

        double shippingFee = ghtkService.calculateFee(address.getProvince(), address.getWard(), totalWeight, isExpress);

        // Tạo Order, snapshot thông tin địa chỉ tại thời điểm đặt hàng
        Order order = new Order();
        order.setUser(user);
        order.setAddress(address);
        order.setCustomerName(address.getCustomerName());
        order.setCustomerPhone(address.getPhone());
        order.setCustomerNote(request.getCustomerNote());
        order.setSnapProvince(address.getProvince());
        order.setSnapWard(address.getWard());
        order.setSnapDetailAddress(address.getDetailAddress());
        order.setShippingAddress(buildFullAddress(address));
        order.setPaymentMethod(request.getPaymentMethod().toUpperCase());
        order.setShippingFee(shippingFee);
        order.setIsExpressShipping(isExpress);
        order.setStatus("PENDING");
        order.setCreatedAt(LocalDateTime.now());

        double itemsTotal = cartItems.stream()
                .mapToDouble(item -> getEffectivePrice(item.getProduct()) * item.getQuantity())
                .sum();
        order.setTotalAmount(itemsTotal + shippingFee);

        Order savedOrder = orderRepository.save(order);

        // Tạo OrderItem từ CartItem
        List<OrderItem> orderItems = new ArrayList<>(cartItems.stream().map(cartItem -> {
            OrderItem oi = new OrderItem();
            oi.setOrder(savedOrder);
            oi.setProduct(cartItem.getProduct());
            oi.setQuantity(cartItem.getQuantity());
            oi.setPrice(getEffectivePrice(cartItem.getProduct()));
            oi.setNote(cartItem.getNote());
            return oi;
        }).toList());
        savedOrder.setItems(orderItems);

        // Sinh mã QR nếu thanh toán online
        if ("VIETQR".equalsIgnoreCase(savedOrder.getPaymentMethod())) {
            String qrUrl = vietQrService.generateQrUrl(savedOrder.getId(), savedOrder.getTotalAmount());
            savedOrder.setQrCodeData(qrUrl);
        }

        // Xóa giỏ hàng sau khi đặt thành công
        cartItemRepository.deleteAll(cartItems);

        return toResponse(savedOrder);
    }

    public List<OrderResponse> getMyOrders(Long userId) {
        return orderRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    public OrderResponse getOrderStatus(Long userId, Long orderId) {
        Order order = getOwnedOrder(userId, orderId);
        return toResponse(order);
    }

    public List<OrderResponse> getAllOrders() {
        return orderRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::toResponse)
                .toList();
    }

    public OrderResponse updateStatus(Long orderId, String newStatus) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn hàng"));
        order.setStatus(newStatus.toUpperCase());
        return toResponse(orderRepository.save(order));
    }

    private Order getOwnedOrder(Long userId, Long orderId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn hàng"));
        if (!order.getUser().getId().equals(userId)) {
            throw new IllegalArgumentException("Đơn hàng không thuộc về bạn");
        }
        return order;
    }

    private double getEffectivePrice(Product p) {
        if (Boolean.TRUE.equals(p.getEnableDiscount()) && p.getDiscountPercent() != null) {
            return p.getPrice() * (1 - p.getDiscountPercent() / 100);
        }
        return p.getPrice();
    }

    private String buildFullAddress(Address a) {
        StringBuilder sb = new StringBuilder();
        if (a.getDetailAddress() != null) sb.append(a.getDetailAddress()).append(", ");
        sb.append(a.getWard()).append(", ");
        if (a.getDistrict() != null) sb.append(a.getDistrict()).append(", ");
        sb.append(a.getProvince());
        return sb.toString();
    }

    private OrderResponse toResponse(Order order) {
        List<OrderItemResponse> items = order.getItems() != null
                ? order.getItems().stream().map(oi -> new OrderItemResponse(
                oi.getProduct().getId(), oi.getProduct().getName(), oi.getProduct().getMainImage(),
                oi.getPrice(), oi.getQuantity(), oi.getNote(), oi.getPrice() * oi.getQuantity()
        )).toList()
                : List.of();

        return new OrderResponse(
                order.getId(), order.getStatus(), order.getCustomerName(), order.getCustomerPhone(),
                order.getShippingAddress(), order.getPaymentMethod(), order.getQrCodeData(),
                order.getShippingFee(), order.getIsExpressShipping(), order.getTotalAmount(),
                order.getCreatedAt(), items
        );
    }
}