package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.AddressRequest;
import com.minembroidery.shop.dto.AddressResponse;
import com.minembroidery.shop.service.AddressService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/addresses")
public class AddressController {

    private final AddressService addressService;

    public AddressController(AddressService addressService) {
        this.addressService = addressService;
    }

    @GetMapping
    public ResponseEntity<List<AddressResponse>> getMyAddresses(Authentication auth) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(addressService.getMyAddresses(userId));
    }

    @PostMapping
    public ResponseEntity<AddressResponse> create(Authentication auth, @Valid @RequestBody AddressRequest request) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(addressService.create(userId, request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<AddressResponse> update(Authentication auth, @PathVariable Long id,
                                                  @Valid @RequestBody AddressRequest request) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(addressService.update(userId, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long id) {
        Long userId = (Long) auth.getPrincipal();
        addressService.delete(userId, id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/set-default")
    public ResponseEntity<AddressResponse> setDefault(Authentication auth, @PathVariable Long id) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(addressService.setDefault(userId, id));
    }
}