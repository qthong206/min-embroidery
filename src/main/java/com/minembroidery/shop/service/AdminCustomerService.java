package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.AdminCustomerDetailResponse;
import com.minembroidery.shop.dto.AdminCustomerResponse;
import com.minembroidery.shop.dto.CustomerOrderSummary;
import com.minembroidery.shop.dto.PageResponse;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.exception.CustomerException;
import com.minembroidery.shop.repository.AddressRepository;
import com.minembroidery.shop.repository.OrderRepository;
import com.minembroidery.shop.repository.UserRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AdminCustomerService {

    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final AddressRepository addressRepository;

    public AdminCustomerService(UserRepository userRepository,
                                OrderRepository orderRepository,
                                AddressRepository addressRepository) {
        this.userRepository = userRepository;
        this.orderRepository = orderRepository;
        this.addressRepository = addressRepository;
    }

    public PageResponse<AdminCustomerResponse> getCustomers(int page, int size, String q, String status) {
        if (page < 0) {
            throw new IllegalArgumentException("Trang không hợp lệ (page >= 0)");
        }
        if (size < 1) {
            throw new IllegalArgumentException("Kích thước trang không hợp lệ (size >= 1)");
        }

        int effectiveSize = Math.min(size, 100);

        final User.UserStatus targetStatus;
        if (status != null && !status.isBlank()) {
            try {
                targetStatus = User.UserStatus.valueOf(status.trim().toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new CustomerException(400, "INVALID_CUSTOMER_STATUS", "Trạng thái khách hàng không hợp lệ: " + status);
            }
        } else {
            targetStatus = null;
        }

        final String cleanQ = (q != null && !q.isBlank()) ? q.trim() : null;

        Specification<User> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            // Always enforce role == USER
            predicates.add(cb.equal(root.get("role"), User.Role.USER));

            if (targetStatus != null) {
                predicates.add(cb.equal(root.get("status"), targetStatus));
            }

            if (cleanQ != null) {
                String pattern = "%" + cleanQ.toLowerCase() + "%";
                List<Predicate> searchPredicates = new ArrayList<>();
                searchPredicates.add(cb.like(cb.lower(root.get("fullName")), pattern));
                searchPredicates.add(cb.like(cb.lower(root.get("email")), pattern));
                searchPredicates.add(cb.like(root.get("phone"), "%" + cleanQ + "%"));
                predicates.add(cb.or(searchPredicates.toArray(new Predicate[0])));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Sort sort = Sort.by(Sort.Order.desc("id"));
        Pageable pageable = PageRequest.of(page, effectiveSize, sort);

        Page<User> userPage = userRepository.findAll(spec, pageable);

        if (userPage.isEmpty()) {
            return new PageResponse<>(
                    List.of(),
                    userPage.getNumber(),
                    userPage.getSize(),
                    userPage.getTotalElements(),
                    userPage.getTotalPages(),
                    userPage.isFirst(),
                    userPage.isLast()
            );
        }

        List<User> users = userPage.getContent();
        List<Long> userIds = users.stream().map(User::getId).toList();
        List<CustomerOrderSummary> summaries = orderRepository.summarizeByUserIds(userIds);
        Map<Long, CustomerOrderSummary> summaryMap = summaries.stream()
                .collect(Collectors.toMap(CustomerOrderSummary::getUserId, Function.identity(), (a, b) -> a));

        List<AdminCustomerResponse> content = users.stream().map(u -> {
            CustomerOrderSummary s = summaryMap.get(u.getId());
            long orderCount = s != null && s.getOrderCount() != null ? s.getOrderCount() : 0L;
            long completedOrderCount = s != null && s.getCompletedOrderCount() != null ? s.getCompletedOrderCount() : 0L;
            Double completedSpent = s != null && s.getCompletedSpent() != null ? s.getCompletedSpent() : 0.0;
            return toCustomerResponse(u, orderCount, completedOrderCount, completedSpent);
        }).toList();

        return new PageResponse<>(
                content,
                userPage.getNumber(),
                userPage.getSize(),
                userPage.getTotalElements(),
                userPage.getTotalPages(),
                userPage.isFirst(),
                userPage.isLast()
        );
    }

    public AdminCustomerDetailResponse getCustomerById(Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new CustomerException(404, "CUSTOMER_NOT_FOUND", "Không tìm thấy khách hàng."));

        if (user.getRole() != User.Role.USER) {
            throw new CustomerException(404, "CUSTOMER_NOT_FOUND", "Không tìm thấy khách hàng.");
        }

        List<CustomerOrderSummary> summaries = orderRepository.summarizeByUserIds(List.of(user.getId()));
        CustomerOrderSummary s = summaries.isEmpty() ? null : summaries.get(0);
        long orderCount = s != null && s.getOrderCount() != null ? s.getOrderCount() : 0L;
        long completedOrderCount = s != null && s.getCompletedOrderCount() != null ? s.getCompletedOrderCount() : 0L;
        Double completedSpent = s != null && s.getCompletedSpent() != null ? s.getCompletedSpent() : 0.0;

        long addressCount = addressRepository.countByUserId(user.getId());

        AdminCustomerResponse customer = toCustomerResponse(user, orderCount, completedOrderCount, completedSpent);
        return new AdminCustomerDetailResponse(customer, addressCount);
    }

    @Transactional
    public AdminCustomerResponse updateCustomerStatus(Long id, String newStatusStr, Long actingAdminId) {
        if (newStatusStr == null || newStatusStr.isBlank()) {
            throw new CustomerException(400, "INVALID_CUSTOMER_STATUS", "Trạng thái không được để trống.");
        }

        String normalized = newStatusStr.trim().toUpperCase();
        if (!"ACTIVE".equals(normalized) && !"DISABLED".equals(normalized)) {
            throw new CustomerException(400, "INVALID_CUSTOMER_STATUS", "Trạng thái không hợp lệ: " + newStatusStr);
        }

        User.UserStatus targetStatus = User.UserStatus.valueOf(normalized);

        User user = userRepository.findByIdWithLock(id)
                .orElseThrow(() -> new CustomerException(404, "CUSTOMER_NOT_FOUND", "Không tìm thấy khách hàng."));

        if (user.getRole() != User.Role.USER) {
            throw new CustomerException(404, "CUSTOMER_NOT_FOUND", "Không tìm thấy khách hàng.");
        }

        if (id != null && id.equals(actingAdminId) && targetStatus == User.UserStatus.DISABLED) {
            throw new CustomerException(400, "CANNOT_DISABLE_SELF", "Không thể vô hiệu hóa tài khoản của chính mình.");
        }

        if (user.getStatus() == User.UserStatus.PENDING_VERIFICATION) {
            throw new CustomerException(400, "CUSTOMER_STATUS_NOT_MANAGEABLE", "Không thể thay đổi trạng thái tài khoản đang chờ xác minh.");
        }

        if (user.getStatus() == targetStatus) {
            throw new CustomerException(400, "INVALID_CUSTOMER_STATUS_TRANSITION", "Tài khoản đã ở trạng thái " + targetStatus.name() + ".");
        }

        if (targetStatus == User.UserStatus.ACTIVE && user.getEmailVerifiedAt() == null) {
            throw new CustomerException(400, "CUSTOMER_STATUS_NOT_MANAGEABLE", "Không thể kích hoạt tài khoản chưa xác minh email.");
        }

        if (targetStatus == User.UserStatus.DISABLED) {
            user.setStatus(User.UserStatus.DISABLED);
            user.setTokenVersion((user.getTokenVersion() != null ? user.getTokenVersion() : 0L) + 1);
        } else {
            user.setStatus(User.UserStatus.ACTIVE);
        }

        user.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        User saved = userRepository.save(user);

        List<CustomerOrderSummary> summaries = orderRepository.summarizeByUserIds(List.of(saved.getId()));
        CustomerOrderSummary s = summaries.isEmpty() ? null : summaries.get(0);
        long orderCount = s != null && s.getOrderCount() != null ? s.getOrderCount() : 0L;
        long completedOrderCount = s != null && s.getCompletedOrderCount() != null ? s.getCompletedOrderCount() : 0L;
        Double completedSpent = s != null && s.getCompletedSpent() != null ? s.getCompletedSpent() : 0.0;

        return toCustomerResponse(saved, orderCount, completedOrderCount, completedSpent);
    }

    private AdminCustomerResponse toCustomerResponse(User u, long orderCount, long completedOrderCount, Double completedSpent) {
        return new AdminCustomerResponse(
                u.getId(),
                u.getFullName(),
                u.getEmail(),
                u.getPhone(),
                u.getAvatar(),
                u.getStatus() != null ? u.getStatus().name() : null,
                u.getAuthProvider() != null ? u.getAuthProvider().name() : null,
                u.getEmailVerifiedAt() != null,
                u.getCreatedAt(),
                orderCount,
                completedOrderCount,
                completedSpent
        );
    }
}
