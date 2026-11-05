package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.*;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.exception.CartException;
import com.minembroidery.shop.exception.OrderException;
import com.minembroidery.shop.exception.ShippingException;
import com.minembroidery.shop.repository.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final AddressRepository addressRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final GhtkService ghtkService;
    private final VietQrService vietQrService;
    private final OrderEmailService orderEmailService;
    private final EntityManager entityManager;

    public OrderService(OrderRepository orderRepository, CartRepository cartRepository,
                        CartItemRepository cartItemRepository, AddressRepository addressRepository,
                        UserRepository userRepository, ProductRepository productRepository,
                        GhtkService ghtkService, VietQrService vietQrService,
                        OrderEmailService orderEmailService, EntityManager entityManager) {
        this.orderRepository = orderRepository;
        this.cartRepository = cartRepository;
        this.cartItemRepository = cartItemRepository;
        this.addressRepository = addressRepository;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
        this.ghtkService = ghtkService;
        this.vietQrService = vietQrService;
        this.orderEmailService = orderEmailService;
        this.entityManager = entityManager;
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

        if (address.getProvince() == null || address.getProvince().isBlank()
                || address.getWard() == null || address.getWard().isBlank()) {
            throw new ShippingException(400, "INVALID_ADDRESS", "Địa chỉ giao hàng thiếu thông tin tỉnh/thành hoặc phường/xã.");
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

        double shippingFee = ghtkService.calculateFee(
                address.getProvince().trim(),
                address.getDistrict(),
                address.getWard().trim(),
                totalWeight,
                isExpress
        );

        // Deadlock prevention: sort distinct product IDs ascending before locking
        List<Long> productIds = cartItems.stream()
                .map(item -> item.getProduct().getId())
                .distinct()
                .sorted()
                .toList();

        Map<Long, Product> lockedProducts = new LinkedHashMap<>();
        for (Long productId : productIds) {
            Product product = productRepository.findByIdWithLock(productId)
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sản phẩm"));
            entityManager.refresh(product);
            lockedProducts.put(productId, product);
        }

        // Validate active status and stock availability, then deduct stock
        Map<Long, Integer> requestedQuantities = cartItems.stream()
                .collect(Collectors.groupingBy(item -> item.getProduct().getId(), Collectors.summingInt(CartItem::getQuantity)));

        for (Long productId : productIds) {
            Product product = lockedProducts.get(productId);
            if (product.getIsActive() == null || !product.getIsActive()) {
                throw new CartException(400, "PRODUCT_UNAVAILABLE", "Sản phẩm hiện không khả dụng để đặt hàng.");
            }

            int requestedQuantity = requestedQuantities.getOrDefault(productId, 0);
            // Evaluate availability and deduct against the current database row atomically.
            if (productRepository.deductStockIfAvailable(productId, requestedQuantity) != 1) {
                throw new CartException(400, "OUT_OF_STOCK", "Số lượng yêu cầu vượt quá số lượng tồn kho khả dụng.");
            }

            // This transaction sees its own UPDATE; refresh also resets Hibernate's managed snapshot.
            entityManager.refresh(product);
        }

        // Tạo Order, snapshot thông tin địa chỉ tại thời điểm đặt hàng
        Order order = new Order();
        order.setUser(user);
        order.setAddress(address);
        order.setCustomerName(address.getCustomerName());
        order.setCustomerPhone(address.getPhone());
        order.setCustomerNote(request.getCustomerNote());
        order.setSnapProvince(address.getProvince());
        order.setSnapDistrict(address.getDistrict());
        order.setSnapWard(address.getWard());
        order.setSnapDetailAddress(address.getDetailAddress());
        order.setShippingAddress(buildFullAddress(address));
        order.setPaymentMethod(request.getPaymentMethod().toUpperCase());
        order.setShippingFee(shippingFee);
        order.setIsExpressShipping(isExpress);
        order.setStatus("PENDING");
        order.setPaymentStatus(Order.PaymentStatus.UNCONFIRMED); // All new orders start UNCONFIRMED
        order.setCreatedAt(LocalDateTime.now());

        double itemsTotal = cartItems.stream()
                .mapToDouble(item -> {
                    Product p = lockedProducts.getOrDefault(item.getProduct().getId(), item.getProduct());
                    return getEffectivePrice(p) * item.getQuantity();
                })
                .sum();
        order.setTotalAmount(itemsTotal + shippingFee);

        Order savedOrder = orderRepository.save(order);

        // Tạo OrderItem từ CartItem
        List<OrderItem> orderItems = new ArrayList<>(cartItems.stream().map(cartItem -> {
            Product product = lockedProducts.getOrDefault(cartItem.getProduct().getId(), cartItem.getProduct());
            OrderItem oi = new OrderItem();
            oi.setOrder(savedOrder);
            oi.setProduct(product);
            oi.setQuantity(cartItem.getQuantity());
            oi.setPrice(getEffectivePrice(product));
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

        orderEmailService.sendOrderCreated(savedOrder);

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

    public OrderResponse getOwnedShipment(Long userId, Long orderId) {
        Order order = orderRepository.findById(orderId)
                .filter(candidate -> candidate.getUser().getId().equals(userId))
                .orElseThrow(() -> new OrderException(404, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng."));
        return toResponse(order);
    }

    // ────────────────────────────────────────────────────────────────────────────
    // Valid fulfillment statuses (PAID removed — payment is now in paymentStatus)
    // ────────────────────────────────────────────────────────────────────────────
    private static final Set<String> VALID_ORDER_STATUSES = Set.of(
            "PENDING", "PROCESSING", "SHIPPING", "COMPLETED", "CANCELLED"
    );

    public PageResponse<OrderResponse> getOrdersForAdmin(int page, int size, String status, String q) {
        if (page < 0) {
            throw new IllegalArgumentException("Số trang không hợp lệ (page >= 0)");
        }
        if (size < 1) {
            throw new IllegalArgumentException("Kích thước trang không hợp lệ (size >= 1)");
        }

        int effectiveSize = Math.min(size, 100);

        final String normalizedStatus;
        if (status != null && !status.isBlank()) {
            normalizedStatus = status.trim().toUpperCase();
            if (!VALID_ORDER_STATUSES.contains(normalizedStatus)) {
                throw new OrderException(400, "INVALID_ORDER_STATUS", "Trạng thái đơn hàng không hợp lệ: " + status);
            }
        } else {
            normalizedStatus = null;
        }

        final String cleanQ = (q != null && !q.isBlank()) ? q.trim() : null;

        Specification<Order> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (normalizedStatus != null) {
                predicates.add(cb.equal(root.get("status"), normalizedStatus));
            }

            if (cleanQ != null) {
                String pattern = "%" + cleanQ.toLowerCase() + "%";
                List<Predicate> searchPredicates = new ArrayList<>();

                try {
                    long orderId = Long.parseLong(cleanQ);
                    if (orderId > 0) {
                        searchPredicates.add(cb.equal(root.get("id"), orderId));
                    }
                } catch (NumberFormatException ignored) {}

                searchPredicates.add(cb.like(cb.lower(root.get("customerName")), pattern));
                searchPredicates.add(cb.like(cb.lower(root.get("customerPhone")), pattern));

                Join<Order, User> userJoin = root.join("user", JoinType.LEFT);
                searchPredicates.add(cb.like(cb.lower(userJoin.get("email")), pattern));

                predicates.add(cb.or(searchPredicates.toArray(new Predicate[0])));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Sort sort = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
        Pageable pageable = PageRequest.of(page, effectiveSize, sort);

        // Phase 1: Database-level pagination with exact LIMIT & OFFSET (no in-memory collection fetch)
        Page<Order> orderPage = orderRepository.findAll(spec, pageable);

        if (orderPage.isEmpty()) {
            return new PageResponse<>(
                    List.of(),
                    orderPage.getNumber(),
                    orderPage.getSize(),
                    orderPage.getTotalElements(),
                    orderPage.getTotalPages(),
                    orderPage.isFirst(),
                    orderPage.isLast()
            );
        }

        // Phase 2: Batch fetch items and products for the current page only to eliminate N+1 queries
        List<Long> orderIds = orderPage.getContent().stream().map(Order::getId).toList();
        List<Order> loadedOrders = orderRepository.findAllByIdInWithItems(orderIds);
        Map<Long, Order> orderMap = loadedOrders.stream()
                .collect(Collectors.toMap(Order::getId, Function.identity(), (existing, replacing) -> existing));

        List<OrderResponse> content = orderIds.stream()
                .map(orderMap::get)
                .filter(Objects::nonNull)
                .map(this::toResponse)
                .toList();

        return new PageResponse<>(
                content,
                orderPage.getNumber(),
                orderPage.getSize(),
                orderPage.getTotalElements(),
                orderPage.getTotalPages(),
                orderPage.isFirst(),
                orderPage.isLast()
        );
    }

    public List<OrderResponse> getAllOrders() {
        return orderRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::toResponse)
                .toList();
    }

    public OrderResponse getOrderByIdForAdmin(Long orderId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn hàng"));
        return toResponse(order);
    }

    // ────────────────────────────────────────────────────────────────────────────
    // Fulfillment transition matrix — PAID removed from fulfillment lifecycle.
    // PENDING -> PROCESSING / CANCELLED
    // PROCESSING -> SHIPPING / CANCELLED
    // SHIPPING -> COMPLETED
    // COMPLETED terminal
    // CANCELLED terminal
    // ────────────────────────────────────────────────────────────────────────────
    private static final Map<String, Set<String>> ALLOWED_TRANSITIONS = Map.of(
            "PENDING", Set.of("PROCESSING", "CANCELLED"),
            "PROCESSING", Set.of("SHIPPING", "CANCELLED"),
            "SHIPPING", Set.of("COMPLETED"),
            "COMPLETED", Set.of(),
            "CANCELLED", Set.of()
    );

    @Transactional
    public OrderResponse updateStatus(Long orderId, String newStatus) {
        String targetStatus = newStatus.toUpperCase();

        Order order = orderRepository.findByIdWithLock(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn hàng"));

        String currentStatus = order.getStatus();

        Set<String> allowedNext = ALLOWED_TRANSITIONS.getOrDefault(currentStatus, Set.of());
        if (!allowedNext.contains(targetStatus)) {
            if (currentStatus != null && currentStatus.equalsIgnoreCase(targetStatus)) {
                throw new OrderException(400, "INVALID_ORDER_STATUS_TRANSITION",
                        "Đơn hàng đã ở trạng thái " + currentStatus + ".");
            }
            throw new OrderException(400, "INVALID_ORDER_STATUS_TRANSITION",
                    "Không thể chuyển trạng thái đơn hàng từ " + currentStatus + " sang " + targetStatus + ".");
        }

        // VIETQR Gate Rule: PENDING -> PROCESSING requires paymentStatus == PAID
        if ("PROCESSING".equals(targetStatus)
                && "PENDING".equals(currentStatus)
                && "VIETQR".equalsIgnoreCase(order.getPaymentMethod())
                && order.getPaymentStatus() != Order.PaymentStatus.PAID) {
            throw new OrderException(400, "PAYMENT_REQUIRED",
                    "Đơn hàng VietQR chưa được xác nhận thanh toán. Vui lòng xác nhận thanh toán trước khi chuyển sang Đang xử lý.");
        }

        // Restock inventory atomically if transitioning to CANCELLED
        if ("CANCELLED".equals(targetStatus)) {
            restockOrderItems(order);
        }

        order.setStatus(targetStatus);
        if ("COMPLETED".equals(targetStatus) && order.getCompletedAt() == null) {
            order.setCompletedAt(LocalDateTime.now());
        }
        Order savedOrder = orderRepository.save(order);
        notifyStatusChange(savedOrder, targetStatus);
        return toResponse(savedOrder);
    }

    /**
     * Admin confirms payment for an order.
     *
     * Allowed transitions:
     *   UNCONFIRMED -> PAID
     *   UNKNOWN     -> PAID  (reconcile legacy ambiguous rows)
     *   PAID        -> PAID  (idempotent)
     *
     * Does NOT change order.status. Does NOT affect stock.
     * Works even if order.status == CANCELLED (financial truth is independent).
     */
    @Transactional
    public OrderResponse confirmPayment(Long orderId) {
        Order order = orderRepository.findByIdWithLock(orderId)
                .orElseThrow(() -> new OrderException(404, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng."));

        // PAID -> PAID is idempotent — no mutation
        if (order.getPaymentStatus() == Order.PaymentStatus.PAID) {
            return toResponse(order);
        }

        // UNCONFIRMED or UNKNOWN -> PAID
        order.setPaymentStatus(Order.PaymentStatus.PAID);
        return toResponse(orderRepository.save(order));
    }

    @Transactional
    public OrderResponse createShipment(Long orderId) {
        Order order = orderRepository.findByIdWithLock(orderId)
                .orElseThrow(() -> new OrderException(404, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng."));
        if (order.getTrackingCode() != null && !order.getTrackingCode().isBlank()) {
            throw new ShippingException(409, "SHIPMENT_ALREADY_EXISTS", "Đơn hàng đã có vận đơn.");
        }
        if (!"PROCESSING".equals(order.getStatus())) {
            throw new ShippingException(409, "SHIPMENT_NOT_ALLOWED",
                    "Chỉ có thể tạo vận đơn khi đơn hàng đang được xử lý.");
        }

        GhtkShipmentRequest request = buildShipmentRequest(order);
        GhtkShipmentResult result = ghtkService.createShipment(request);
        if (result == null || result.trackingCode() == null || result.trackingCode().isBlank()) {
            throw new ShippingException(503, "SHIPPING_UNAVAILABLE",
                    "Dịch vụ vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau.");
        }

        LocalDateTime now = LocalDateTime.now();
        order.setShippingProvider("GHTK");
        order.setTrackingCode(result.trackingCode().trim());
        order.setShippingProviderStatus(trimTo(result.providerStatus(), 64));
        order.setShippingStatus(result.normalizedStatus() != null ? result.normalizedStatus() : Order.ShippingStatus.UNKNOWN);
        order.setShippingStatusDescription(trimTo(result.description(), 500));
        order.setShipmentCreatedAt(now);
        order.setShippingLastSyncedAt(now);

        // Creating a provider order is not proof that GHTK has physically received it.
        return toResponse(orderRepository.save(order));
    }

    @Transactional
    public OrderResponse refreshShipment(Long orderId) {
        Order order = orderRepository.findByIdWithLock(orderId)
                .orElseThrow(() -> new OrderException(404, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng."));
        if (order.getTrackingCode() == null || order.getTrackingCode().isBlank()) {
            throw new ShippingException(404, "SHIPMENT_NOT_FOUND", "Đơn hàng chưa có vận đơn để tra cứu.");
        }

        GhtkTrackingResult result = ghtkService.trackShipment(order.getTrackingCode());
        Order.ShippingStatus normalized = result != null && result.normalizedStatus() != null
                ? result.normalizedStatus() : Order.ShippingStatus.UNKNOWN;
        order.setShippingProviderStatus(trimTo(result != null ? result.providerStatus() : null, 64));
        order.setShippingStatus(normalized);
        order.setShippingStatusDescription(trimTo(result != null ? result.description() : null, 500));
        order.setShippingLastSyncedAt(LocalDateTime.now());

        // Shipment state never changes payment truth and never revives/cancels commerce orders.
        String previousStatus = order.getStatus();
        if (normalized == Order.ShippingStatus.IN_TRANSIT && "PROCESSING".equals(order.getStatus())) {
            order.setStatus("SHIPPING");
        } else if (normalized == Order.ShippingStatus.DELIVERED && "SHIPPING".equals(order.getStatus())) {
            order.setStatus("COMPLETED");
            if (order.getCompletedAt() == null) order.setCompletedAt(LocalDateTime.now());
        }
        Order savedOrder = orderRepository.save(order);
        if (!Objects.equals(previousStatus, savedOrder.getStatus())) {
            notifyStatusChange(savedOrder, savedOrder.getStatus());
        }
        return toResponse(savedOrder);
    }

    /**
     * Customer self-cancel: only allowed from PENDING status.
     * Ownership check is performed AFTER acquiring the pessimistic lock
     * to eliminate TOCTOU races with concurrent admin operations.
     *
     * Payment guard (Payment 3):
     *   PENDING + UNCONFIRMED -> allowed
     *   PENDING + PAID        -> blocked (money received, must contact shop)
     *   PENDING + UNKNOWN     -> blocked (may have been paid, must contact shop)
     */
    @Transactional
    public OrderResponse cancelOwnedOrder(Long userId, Long orderId) {
        Order order = orderRepository.findByIdWithLock(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn hàng"));

        // Anti-enumeration: ownership failure returns same error as not-found
        if (!order.getUser().getId().equals(userId)) {
            throw new IllegalArgumentException("Không tìm thấy đơn hàng");
        }

        if (!"PENDING".equals(order.getStatus())) {
            throw new OrderException(400, "ORDER_CANNOT_BE_CANCELLED",
                    "Đơn hàng không thể hủy ở trạng thái hiện tại.");
        }

        // Payment guard: only allow self-cancel if payment is definitively unconfirmed
        if (order.getPaymentStatus() != Order.PaymentStatus.UNCONFIRMED) {
            throw new OrderException(400, "PAID_ORDER_CANNOT_CANCEL",
                    "Đơn hàng có thể đã được thanh toán. Vui lòng liên hệ cửa hàng để được hỗ trợ hủy và hoàn tiền.");
        }

        // Reuse shared restock core — no duplicate logic
        restockOrderItems(order);
        order.setStatus("CANCELLED");
        // paymentStatus stays UNCONFIRMED — do not mutate payment truth on cancel
        Order savedOrder = orderRepository.save(order);
        orderEmailService.sendOrderCancelled(savedOrder);
        return toResponse(savedOrder);
    }

    private void notifyStatusChange(Order order, String status) {
        switch (status) {
            case "PROCESSING" -> orderEmailService.sendOrderProcessing(order);
            case "SHIPPING" -> orderEmailService.sendOrderShipping(order);
            case "COMPLETED" -> orderEmailService.sendOrderCompleted(order);
            case "CANCELLED" -> orderEmailService.sendOrderCancelled(order);
            default -> { }
        }
    }

    private void restockOrderItems(Order order) {
        List<OrderItem> items = order.getItems();
        if (items == null || items.isEmpty()) {
            return;
        }

        // Deadlock prevention: sort distinct product IDs ascending before locking
        List<Long> productIds = items.stream()
                .map(item -> item.getProduct().getId())
                .distinct()
                .sorted()
                .toList();

        Map<Long, Product> lockedProducts = new LinkedHashMap<>();
        for (Long productId : productIds) {
            Product product = productRepository.findByIdWithLock(productId)
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sản phẩm"));
            entityManager.refresh(product);
            lockedProducts.put(productId, product);
        }

        Map<Long, Integer> restockQuantities = items.stream()
                .collect(Collectors.groupingBy(item -> item.getProduct().getId(), Collectors.summingInt(OrderItem::getQuantity)));

        for (Long productId : productIds) {
            Product product = lockedProducts.get(productId);
            int addQty = restockQuantities.getOrDefault(productId, 0);
            if (productRepository.restoreStock(productId, addQty) != 1) {
                throw new IllegalArgumentException("Không thể hoàn lại số lượng tồn kho cho sản phẩm");
            }
            entityManager.refresh(product);
        }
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

    private GhtkShipmentRequest buildShipmentRequest(Order order) {
        if (isBlank(order.getCustomerName()) || isBlank(order.getCustomerPhone())
                || isBlank(order.getSnapDetailAddress()) || isBlank(order.getSnapProvince())
                || isBlank(order.getSnapWard()) || order.getTotalAmount() == null
                || order.getItems() == null || order.getItems().isEmpty()) {
            throw new ShippingException(400, "SHIPMENT_DATA_INCOMPLETE",
                    "Đơn hàng thiếu dữ liệu người nhận, địa chỉ hoặc sản phẩm để tạo vận đơn.");
        }

        List<GhtkShipmentRequest.Product> products = new ArrayList<>();
        long declaredValue = 0L;
        for (OrderItem item : order.getItems()) {
            if (item.getProduct() == null || isBlank(item.getProduct().getName())
                    || item.getQuantity() == null || item.getQuantity() <= 0
                    || item.getPrice() == null || item.getPrice() < 0) {
                throw new ShippingException(400, "SHIPMENT_DATA_INCOMPLETE",
                        "Đơn hàng có sản phẩm thiếu dữ liệu bắt buộc để tạo vận đơn.");
            }
            Product product = item.getProduct();
            Integer grams = product.getTrongLuongRieng();
            if ((grams == null || grams <= 0) && product.getCategory() != null) {
                grams = product.getCategory().getTrongLuongMacDinh();
            }
            if (grams == null || grams <= 0) {
                throw new ShippingException(400, "SHIPMENT_DATA_INCOMPLETE",
                        "Sản phẩm chưa có khối lượng để tạo vận đơn.");
            }
            long price = Math.round(item.getPrice());
            declaredValue = Math.addExact(declaredValue, Math.multiplyExact(price, item.getQuantity().longValue()));
            products.add(new GhtkShipmentRequest.Product(
                    product.getName(), grams / 1000.0, item.getQuantity(), price));
        }
        long codAmount = "COD".equalsIgnoreCase(order.getPaymentMethod())
                && order.getPaymentStatus() != Order.PaymentStatus.PAID
                ? Math.round(order.getTotalAmount()) : 0L;
        System.out.println("Declared value for shipment: " + declaredValue);
        return new GhtkShipmentRequest(products, new GhtkShipmentRequest.ShipmentOrder(
                "MIN-ORDER-" + order.getId(), order.getCustomerName(), order.getCustomerPhone(),
                order.getSnapDetailAddress(), order.getSnapProvince(), order.getSnapDistrict(), order.getSnapWard(),
                codAmount, declaredValue, Boolean.TRUE.equals(order.getIsExpressShipping())));
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String trimTo(String value, int maxLength) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.length() <= maxLength ? trimmed : trimmed.substring(0, maxLength);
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

        String paymentStatusStr = order.getPaymentStatus() != null
                ? order.getPaymentStatus().name()
                : Order.PaymentStatus.UNKNOWN.name();

        return new OrderResponse(
                order.getId(), order.getStatus(), paymentStatusStr,
                order.getShippingProvider(), order.getTrackingCode(),
                order.getShippingStatus() != null ? order.getShippingStatus().name() : null,
                order.getShippingStatusDescription(), order.getShipmentCreatedAt(), order.getShippingLastSyncedAt(),
                order.getCustomerName(), order.getCustomerPhone(), order.getCustomerNote(),
                order.getShippingAddress(), order.getPaymentMethod(), order.getQrCodeData(),
                order.getShippingFee(), order.getIsExpressShipping(), order.getTotalAmount(),
                order.getCreatedAt(), items
        );
    }
}
