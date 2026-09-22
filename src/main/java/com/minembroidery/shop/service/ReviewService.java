package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.ReviewEligibilityResponse;
import com.minembroidery.shop.dto.ReviewRequest;
import com.minembroidery.shop.dto.ReviewResponse;
import com.minembroidery.shop.dto.ReviewSummaryResponse;
import com.minembroidery.shop.entity.Review;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.exception.ReviewException;
import com.minembroidery.shop.repository.OrderItemRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.ReviewRepository;
import com.minembroidery.shop.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class ReviewService {
    private static final Pattern HTML_TAG = Pattern.compile("<[^>]*>");

    private final ReviewRepository reviews;
    private final ProductRepository products;
    private final UserRepository users;
    private final OrderItemRepository orderItems;

    public ReviewService(ReviewRepository reviews, ProductRepository products,
                         UserRepository users, OrderItemRepository orderItems) {
        this.reviews = reviews;
        this.products = products;
        this.users = users;
        this.orderItems = orderItems;
    }

    @Transactional(readOnly = true)
    public List<ReviewResponse> getProductReviews(Long productId) {
        requireProduct(productId);
        return reviews.findByProductIdOrderByCreatedAtDesc(productId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ReviewSummaryResponse getSummary(Long productId) {
        List<Review> productReviews = reviews.findByProductIdOrderByCreatedAtDesc(productId);
        if (!products.existsById(productId)) {
            throw new ReviewException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm.");
        }
        Map<Integer, Long> breakdown = new LinkedHashMap<>();
        for (int rating = 5; rating >= 1; rating--) breakdown.put(rating, 0L);
        long total = 0;
        for (Review review : productReviews) {
            int rating = review.getRating();
            breakdown.computeIfPresent(rating, (key, count) -> count + 1);
            total += rating;
        }
        double average = productReviews.isEmpty() ? 0D : (double) total / productReviews.size();
        return new ReviewSummaryResponse(average, productReviews.size(), breakdown);
    }

    @Transactional(readOnly = true)
    public List<ReviewResponse> getMine(Long userId) {
        return reviews.findByUserIdOrderByCreatedAtDesc(userId).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ReviewEligibilityResponse eligibility(Long userId, Long productId) {
        requireProduct(productId);
        User user = requireReviewUser(userId);
        boolean eligible = completedPurchaseExists(user.getId(), productId);
        ReviewResponse existing = reviews.findByUserIdAndProductId(userId, productId)
                .map(this::toResponse).orElse(null);
        return new ReviewEligibilityResponse(eligible, existing);
    }

    @Transactional
    public ReviewResponse create(Long userId, Long productId, ReviewRequest request) {
        User user = requireReviewUser(userId);
        var product = requireProduct(productId);
        if (!completedPurchaseExists(userId, productId)) {
            throw new ReviewException(403, "REVIEW_NOT_ELIGIBLE",
                    "Bạn chỉ có thể đánh giá sản phẩm trong đơn hàng đã hoàn tất của mình.");
        }
        if (reviews.findByUserIdAndProductId(userId, productId).isPresent()) {
            throw new ReviewException(409, "REVIEW_ALREADY_EXISTS",
                    "Bạn đã đánh giá sản phẩm này. Vui lòng sửa đánh giá hiện có.");
        }
        Review review = new Review();
        review.setUser(user);
        review.setProduct(product);
        review.setRating(request.rating());
        review.setContent(normalizeComment(request.comment()));
        LocalDateTime now = LocalDateTime.now();
        review.setCreatedAt(now);
        review.setUpdatedAt(now);
        try {
            return toResponse(reviews.saveAndFlush(review));
        } catch (DataIntegrityViolationException exception) {
            throw new ReviewException(409, "REVIEW_ALREADY_EXISTS",
                    "Bạn đã đánh giá sản phẩm này. Vui lòng sửa đánh giá hiện có.");
        }
    }

    @Transactional
    public ReviewResponse update(Long userId, Long reviewId, ReviewRequest request) {
        Review review = ownedReview(userId, reviewId);
        review.setRating(request.rating());
        review.setContent(normalizeComment(request.comment()));
        review.setUpdatedAt(LocalDateTime.now());
        return toResponse(reviews.save(review));
    }

    @Transactional
    public void delete(Long userId, Long reviewId) {
        reviews.delete(ownedReview(userId, reviewId));
    }

    private Review ownedReview(Long userId, Long reviewId) {
        return reviews.findById(reviewId)
                .filter(review -> review.getUser().getId().equals(userId))
                .orElseThrow(() -> new ReviewException(404, "REVIEW_NOT_FOUND", "Không tìm thấy đánh giá."));
    }

    private User requireReviewUser(Long userId) {
        User user = users.findById(userId)
                .orElseThrow(() -> new ReviewException(404, "USER_NOT_FOUND", "Không tìm thấy tài khoản."));
        if (user.getRole() != User.Role.USER) {
            throw new ReviewException(403, "REVIEW_NOT_ALLOWED", "Chỉ khách hàng mới có thể đánh giá sản phẩm.");
        }
        return user;
    }

    private com.minembroidery.shop.entity.Product requireProduct(Long productId) {
        return products.findById(productId)
                .orElseThrow(() -> new ReviewException(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm."));
    }

    private boolean completedPurchaseExists(Long userId, Long productId) {
        return orderItems.countByOrderUserIdAndProductIdAndOrderStatus(userId, productId, "COMPLETED") > 0;
    }

    private String normalizeComment(String value) {
        if (value == null || value.isBlank()) return null;
        String trimmed = value.trim();
        if (trimmed.length() > 2000) {
            throw new ReviewException(400, "REVIEW_CONTENT_TOO_LONG",
                    "Nội dung đánh giá không được vượt quá 2000 ký tự.");
        }
        if (HTML_TAG.matcher(trimmed).find()) {
            throw new ReviewException(400, "REVIEW_CONTENT_INVALID",
                    "Nội dung đánh giá không được chứa mã HTML.");
        }
        return trimmed;
    }

    private ReviewResponse toResponse(Review review) {
        return new ReviewResponse(review.getId(), review.getProduct().getId(), review.getRating(),
                review.getContent(), review.getUser().getFullName(), review.getCreatedAt(), review.getUpdatedAt());
    }
}
