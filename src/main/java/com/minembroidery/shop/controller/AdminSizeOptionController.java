package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.SizeOptionRequest;
import com.minembroidery.shop.dto.SizeOptionResponse;
import com.minembroidery.shop.service.AdminSizeOptionService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/sizes")
public class AdminSizeOptionController {
    private final AdminSizeOptionService service;

    public AdminSizeOptionController(AdminSizeOptionService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<SizeOptionResponse>> getAll(@RequestParam(required = false) Long categoryId) {
        return ResponseEntity.ok(service.getAll(categoryId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<SizeOptionResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok(service.getById(id));
    }

    @PostMapping
    public ResponseEntity<SizeOptionResponse> create(@Valid @RequestBody SizeOptionRequest request) {
        return ResponseEntity.ok(service.create(request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<SizeOptionResponse> update(@PathVariable Long id,
                                                     @Valid @RequestBody SizeOptionRequest request) {
        return ResponseEntity.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
