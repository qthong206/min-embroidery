package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.Expense;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface ExpenseRepository extends JpaRepository<Expense, Long>, JpaSpecificationExecutor<Expense> {
    List<Expense> findByDateBetween(LocalDate start, LocalDate end);

    @Query("SELECT COALESCE(SUM(e.amount), 0.0) FROM Expense e WHERE e.date >= :start AND e.date <= :end")
    Double getExpenseTotalBetween(@Param("start") LocalDate start, @Param("end") LocalDate end);

    @Query("SELECT e.date, SUM(e.amount) FROM Expense e WHERE e.date >= :start AND e.date <= :end GROUP BY e.date")
    List<Object[]> getDailyExpensesBetween(@Param("start") LocalDate start, @Param("end") LocalDate end);
}