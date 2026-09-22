package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.ReviewEligibilityResponse;
import com.minembroidery.shop.dto.ReviewRequest;
import com.minembroidery.shop.dto.ReviewResponse;
import com.minembroidery.shop.dto.ReviewSummaryResponse;
import com.minembroidery.shop.service.ReviewService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/reviews")
public class ReviewController {
    private final ReviewService reviews;

    public ReviewController(ReviewService reviews) {
        this.reviews = reviews;
    }

    @GetMapping("/product/{productId}")
    public ResponseEntity<List<ReviewResponse>> productReviews(@PathVariable Long productId) {
        return ResponseEntity.ok(reviews.getProductReviews(productId));
    }

    @GetMapping("/product/{productId}/summary")
    public ResponseEntity<ReviewSummaryResponse> summary(@PathVariable Long productId) {
        return ResponseEntity.ok(reviews.getSummary(productId));
    }

    @GetMapping("/me")
    public ResponseEntity<List<ReviewResponse>> mine(Authentication authentication) {
        return ResponseEntity.ok(reviews.getMine((Long) authentication.getPrincipal()));
    }

    @GetMapping("/eligibility/{productId}")
    public ResponseEntity<ReviewEligibilityResponse> eligibility(Authentication authentication,
                                                                  @PathVariable Long productId) {
        return ResponseEntity.ok(reviews.eligibility((Long) authentication.getPrincipal(), productId));
    }

    @PostMapping("/product/{productId}")
    public ResponseEntity<ReviewResponse> create(Authentication authentication, @PathVariable Long productId,
                                                  @Valid @RequestBody ReviewRequest request) {
        return ResponseEntity.ok(reviews.create((Long) authentication.getPrincipal(), productId, request));
    }

    @PutMapping("/{reviewId}")
    public ResponseEntity<ReviewResponse> update(Authentication authentication, @PathVariable Long reviewId,
                                                  @Valid @RequestBody ReviewRequest request) {
        return ResponseEntity.ok(reviews.update((Long) authentication.getPrincipal(), reviewId, request));
    }

    @DeleteMapping("/{reviewId}")
    public ResponseEntity<Void> delete(Authentication authentication, @PathVariable Long reviewId) {
        reviews.delete((Long) authentication.getPrincipal(), reviewId);
        return ResponseEntity.noContent().build();
    }
}
