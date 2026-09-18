package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.AdminExpensePageResponse;
import com.minembroidery.shop.dto.ExpenseRequest;
import com.minembroidery.shop.dto.ExpenseResponse;
import com.minembroidery.shop.service.AdminExpenseService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/admin/expenses")
public class AdminExpenseController {

    private final AdminExpenseService adminExpenseService;

    public AdminExpenseController(AdminExpenseService adminExpenseService) {
        this.adminExpenseService = adminExpenseService;
    }

    @GetMapping
    public ResponseEntity<AdminExpensePageResponse> getExpenses(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(adminExpenseService.getExpenses(page, size, q, from, to));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ExpenseResponse> getExpenseById(@PathVariable Long id) {
        return ResponseEntity.ok(adminExpenseService.getExpenseById(id));
    }

    @PostMapping
    public ResponseEntity<ExpenseResponse> createExpense(@RequestBody ExpenseRequest request) {
        return ResponseEntity.ok(adminExpenseService.createExpense(request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ExpenseResponse> updateExpense(
            @PathVariable Long id,
            @RequestBody ExpenseRequest request) {
        return ResponseEntity.ok(adminExpenseService.updateExpense(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteExpense(@PathVariable Long id) {
        adminExpenseService.deleteExpense(id);
        return ResponseEntity.noContent().build();
    }
}
