package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.ProductResponse;
import com.minembroidery.shop.service.RecommendationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
public class RecommendationController {
    private final RecommendationService recommendations;

    public RecommendationController(RecommendationService recommendations) {
        this.recommendations = recommendations;
    }

    @GetMapping("/api/recommendations")
    public ResponseEntity<List<ProductResponse>> home(Authentication authentication,
                                                       @RequestParam(defaultValue = "16") int limit) {
        return ResponseEntity.ok(recommendations.recommend(userId(authentication), null, limit));
    }

    @GetMapping("/api/products/{productId}/recommendations")
    public ResponseEntity<List<ProductResponse>> forProduct(Authentication authentication,
                                                             @PathVariable Long productId,
                                                             @RequestParam(defaultValue = "4") int limit) {
        return ResponseEntity.ok(recommendations.recommend(userId(authentication), productId, limit));
    }

    @PostMapping("/api/recommendations/views/{productId}")
    public ResponseEntity<Void> recordView(Authentication authentication, @PathVariable Long productId) {
        recommendations.recordView((Long) authentication.getPrincipal(), productId);
        return ResponseEntity.noContent().build();
    }

    private Long userId(Authentication authentication) {
        return authentication != null && authentication.getPrincipal() instanceof Long id ? id : null;
    }
}
