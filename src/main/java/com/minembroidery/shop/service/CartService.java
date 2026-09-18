package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.*;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.repository.*;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class CartService {

    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;

    public CartService(CartRepository cartRepository, CartItemRepository cartItemRepository,
                       ProductRepository productRepository, UserRepository userRepository) {
        this.cartRepository = cartRepository;
        this.cartItemRepository = cartItemRepository;
        this.productRepository = productRepository;
        this.userRepository = userRepository;
    }

    public CartResponse getMyCart(Long userId) {
        Cart cart = getOrCreateCart(userId);
        return toResponse(cart);
    }

    public CartResponse addItem(Long userId, CartItemRequest request) {
        Cart cart = getOrCreateCart(userId);
        Product product = productRepository.findById(request.getProductId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sản phẩm"));

        CartItem item = cartItemRepository.findByCartIdAndProductId(cart.getId(), product.getId())
                .orElse(null);

        if (item != null) {
            // Đã có trong giỏ -> cộng dồn số lượng
            item.setQuantity(item.getQuantity() + request.getQuantity());
        } else {
            item = new CartItem();
            item.setCart(cart);
            item.setProduct(product);
            item.setQuantity(request.getQuantity());
            item.setNote(request.getNote());
        }
        cartItemRepository.save(item);

        return toResponse(cart);
    }

    public CartResponse updateItemQuantity(Long userId, Long itemId, Integer quantity) {
        if (quantity == null || quantity < 1) {
            throw new IllegalArgumentException("Số lượng phải lớn hơn 0");
        }
        CartItem item = getOwnedCartItem(userId, itemId);
        item.setQuantity(quantity);
        cartItemRepository.save(item);
        return toResponse(item.getCart());
    }

    public CartResponse removeItem(Long userId, Long itemId) {
        CartItem item = getOwnedCartItem(userId, itemId);
        Cart cart = item.getCart();
        cartItemRepository.delete(item);
        return toResponse(cart);
    }

    public void clearCart(Long userId) {
        Cart cart = getOrCreateCart(userId);
        List<CartItem> items = cartItemRepository.findByCartId(cart.getId());
        cartItemRepository.deleteAll(items);
    }

    private Cart getOrCreateCart(Long userId) {
        return cartRepository.findByUserId(userId).orElseGet(() -> {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy user"));
            Cart newCart = new Cart();
            newCart.setUser(user);
            return cartRepository.save(newCart);
        });
    }

    // Đảm bảo item trong giỏ hàng thuộc đúng user đang gọi API
    private CartItem getOwnedCartItem(Long userId, Long itemId) {
        CartItem item = cartItemRepository.findById(itemId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sản phẩm trong giỏ"));
        if (!item.getCart().getUser().getId().equals(userId)) {
            throw new IllegalArgumentException("Bạn không có quyền thao tác giỏ hàng này");
        }
        return item;
    }

    private CartResponse toResponse(Cart cart) {
        List<CartItem> items = cartItemRepository.findByCartId(cart.getId());

        List<CartItemResponse> itemResponses = items.stream().map(item -> {
            Product p = item.getProduct();
            double effectivePrice = getEffectivePrice(p);
            double subtotal = effectivePrice * item.getQuantity();
            return new CartItemResponse(
                    item.getId(), p.getId(), p.getName(), p.getMainImage(),
                    effectivePrice, item.getQuantity(), item.getNote(), subtotal
            );
        }).toList();

        double total = itemResponses.stream().mapToDouble(CartItemResponse::getSubtotal).sum();

        return new CartResponse(cart.getId(), itemResponses, total);
    }

    // Tính giá thực tế sau khi áp dụng giảm giá (nếu có bật enableDiscount)
    private double getEffectivePrice(Product p) {
        if (Boolean.TRUE.equals(p.getEnableDiscount()) && p.getDiscountPercent() != null) {
            return p.getPrice() * (1 - p.getDiscountPercent() / 100);
        }
        return p.getPrice();
    }
}