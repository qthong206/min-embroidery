package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.AdminExpensePageResponse;
import com.minembroidery.shop.dto.ExpenseRequest;
import com.minembroidery.shop.dto.ExpenseResponse;
import com.minembroidery.shop.entity.Expense;
import com.minembroidery.shop.exception.ExpenseException;
import com.minembroidery.shop.repository.ExpenseRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Service
public class AdminExpenseService {

    private final ExpenseRepository expenseRepository;
    private final EntityManager entityManager;

    public AdminExpenseService(ExpenseRepository expenseRepository, EntityManager entityManager) {
        this.expenseRepository = expenseRepository;
        this.entityManager = entityManager;
    }

    public AdminExpensePageResponse getExpenses(int page, int size, String q, LocalDate from, LocalDate to) {
        if (page < 0) {
            throw new IllegalArgumentException("Trang không hợp lệ (page >= 0)");
        }
        if (size < 1) {
            throw new IllegalArgumentException("Kích thước trang không hợp lệ (size >= 1)");
        }

        int effectiveSize = Math.min(size, 100);

        if (from != null && to != null && from.isAfter(to)) {
            throw new ExpenseException(400, "INVALID_EXPENSE_DATA", "Ngày bắt đầu không được lớn hơn ngày kết thúc.");
        }

        final String cleanQ = (q != null && !q.isBlank()) ? q.trim() : null;

        Specification<Expense> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (cleanQ != null) {
                String pattern = "%" + cleanQ.toLowerCase() + "%";
                List<Predicate> searchPredicates = new ArrayList<>();
                searchPredicates.add(cb.like(cb.lower(root.get("name")), pattern));
                searchPredicates.add(cb.like(cb.lower(root.get("note")), pattern));
                predicates.add(cb.or(searchPredicates.toArray(new Predicate[0])));
            }

            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("date"), from));
            }

            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("date"), to));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Sort sort = Sort.by(Sort.Order.desc("date"), Sort.Order.desc("id"));
        Pageable pageable = PageRequest.of(page, effectiveSize, sort);

        Page<Expense> expensePage = expenseRepository.findAll(spec, pageable);

        // Aggregate total spend matching the exact same filters
        CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        CriteriaQuery<Double> cq = cb.createQuery(Double.class);
        Root<Expense> root = cq.from(Expense.class);
        cq.select(cb.coalesce(cb.sum(root.get("amount")), 0.0));
        Predicate predicate = spec.toPredicate(root, cq, cb);
        if (predicate != null) {
            cq.where(predicate);
        }
        Double filteredTotal = entityManager.createQuery(cq).getSingleResult();

        List<ExpenseResponse> content = expensePage.getContent().stream()
                .map(this::toResponse)
                .toList();

        return new AdminExpensePageResponse(
                content,
                expensePage.getNumber(),
                expensePage.getSize(),
                expensePage.getTotalElements(),
                expensePage.getTotalPages(),
                expensePage.isFirst(),
                expensePage.isLast(),
                filteredTotal
        );
    }

    public ExpenseResponse getExpenseById(Long id) {
        Expense expense = expenseRepository.findById(id)
                .orElseThrow(() -> new ExpenseException(404, "EXPENSE_NOT_FOUND", "Không tìm thấy khoản chi."));
        return toResponse(expense);
    }

    @Transactional
    public ExpenseResponse createExpense(ExpenseRequest request) {
        validateRequest(request);

        Expense expense = new Expense();
        expense.setName(request.name().trim());
        expense.setAmount(request.amount());
        expense.setDate(request.date());
        expense.setNote(request.note() != null ? request.note().trim() : null);

        Expense saved = expenseRepository.save(expense);
        return toResponse(saved);
    }

    @Transactional
    public ExpenseResponse updateExpense(Long id, ExpenseRequest request) {
        validateRequest(request);

        Expense expense = expenseRepository.findById(id)
                .orElseThrow(() -> new ExpenseException(404, "EXPENSE_NOT_FOUND", "Không tìm thấy khoản chi."));

        expense.setName(request.name().trim());
        expense.setAmount(request.amount());
        expense.setDate(request.date());
        expense.setNote(request.note() != null ? request.note().trim() : null);

        Expense saved = expenseRepository.save(expense);
        return toResponse(saved);
    }

    @Transactional
    public void deleteExpense(Long id) {
        Expense expense = expenseRepository.findById(id)
                .orElseThrow(() -> new ExpenseException(404, "EXPENSE_NOT_FOUND", "Không tìm thấy khoản chi."));
        expenseRepository.delete(expense);
    }

    private void validateRequest(ExpenseRequest request) {
        if (request == null) {
            throw new ExpenseException(400, "INVALID_EXPENSE_DATA", "Dữ liệu khoản chi không được để trống.");
        }
        if (request.name() == null || request.name().isBlank()) {
            throw new ExpenseException(400, "INVALID_EXPENSE_DATA", "Tên khoản chi không được để trống.");
        }
        if (request.amount() == null || request.amount() <= 0) {
            throw new ExpenseException(400, "INVALID_EXPENSE_DATA", "Số tiền phải lớn hơn 0.");
        }
        if (request.date() == null) {
            throw new ExpenseException(400, "INVALID_EXPENSE_DATA", "Ngày chi không được để trống.");
        }
    }

    private ExpenseResponse toResponse(Expense expense) {
        return new ExpenseResponse(
                expense.getId(),
                expense.getName(),
                expense.getAmount(),
                expense.getDate(),
                expense.getNote()
        );
    }
}
