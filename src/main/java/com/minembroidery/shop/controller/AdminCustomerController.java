package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.AdminCustomerDetailResponse;
import com.minembroidery.shop.dto.AdminCustomerResponse;
import com.minembroidery.shop.dto.AdminCustomerStatusRequest;
import com.minembroidery.shop.dto.PageResponse;
import com.minembroidery.shop.service.AdminCustomerService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/customers")
public class AdminCustomerController {

    private final AdminCustomerService adminCustomerService;

    public AdminCustomerController(AdminCustomerService adminCustomerService) {
        this.adminCustomerService = adminCustomerService;
    }

    @GetMapping
    public ResponseEntity<PageResponse<AdminCustomerResponse>> getCustomers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(adminCustomerService.getCustomers(page, size, q, status));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminCustomerDetailResponse> getCustomerById(@PathVariable Long id) {
        return ResponseEntity.ok(adminCustomerService.getCustomerById(id));
    }

    @PutMapping("/{id}/status")
    public ResponseEntity<AdminCustomerResponse> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody AdminCustomerStatusRequest request,
            Authentication auth) {
        Long actingAdminId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(adminCustomerService.updateCustomerStatus(id, request.status(), actingAdminId));
    }
}
