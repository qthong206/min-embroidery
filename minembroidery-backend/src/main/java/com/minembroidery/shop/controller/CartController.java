package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.CartItemRequest;
import com.minembroidery.shop.dto.CartItemUpdateRequest;
import com.minembroidery.shop.dto.CartResponse;
import com.minembroidery.shop.service.CartService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/cart")
public class CartController {

    private final CartService cartService;

    public CartController(CartService cartService) {
        this.cartService = cartService;
    }

    @GetMapping
    public ResponseEntity<CartResponse> getMyCart(Authentication auth) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(cartService.getMyCart(userId));
    }

    @PostMapping("/items")
    public ResponseEntity<CartResponse> addItem(Authentication auth, @Valid @RequestBody CartItemRequest request) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(cartService.addItem(userId, request));
    }

    @PutMapping("/items/{itemId}")
    public ResponseEntity<CartResponse> updateItem(Authentication auth, @PathVariable Long itemId,
                                                   @Valid @RequestBody CartItemUpdateRequest request) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(cartService.updateItemQuantity(userId, itemId, request.getQuantity()));
    }

    @DeleteMapping("/items/{itemId}")
    public ResponseEntity<CartResponse> removeItem(Authentication auth, @PathVariable Long itemId) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(cartService.removeItem(userId, itemId));
    }

    @DeleteMapping
    public ResponseEntity<Void> clearCart(Authentication auth) {
        Long userId = (Long) auth.getPrincipal();
        cartService.clearCart(userId);
        return ResponseEntity.noContent().build();
    }
}