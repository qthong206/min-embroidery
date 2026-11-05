package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface ProductRepository extends JpaRepository<Product, Long> {
    List<Product> findByCategoryId(Long categoryId);
    boolean existsByCategoryId(Long categoryId);
    boolean existsBySizeOptionId(Long sizeOptionId);
    List<Product> findByIsActiveTrue();
    List<Product> findByIsNewTrueAndIsActiveTrue();

    @Query("SELECT p FROM Product p LEFT JOIN FETCH p.category WHERE p.isActive = true AND p.stock > 0")
    List<Product> findRecommendable();

    @Query("SELECT p FROM Product p LEFT JOIN FETCH p.category WHERE p.id = :id")
    java.util.Optional<Product> findByIdWithCategory(@Param("id") Long id);

    @Query("SELECT p FROM Product p LEFT JOIN FETCH p.category WHERE p.category.id = :categoryId")
    List<Product> findByCategoryIdWithCategory(@Param("categoryId") Long categoryId);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Product p WHERE p.id = :id")
    java.util.Optional<Product> findByIdWithLock(@Param("id") Long id);

    @Modifying(flushAutomatically = true)
    @Query(value = "UPDATE products SET stock = stock - :quantity "
            + "WHERE id = :id AND is_active = true AND stock >= :quantity AND :quantity > 0", nativeQuery = true)
    int deductStockIfAvailable(@Param("id") Long id, @Param("quantity") int quantity);

    @Modifying(flushAutomatically = true)
    @Query(value = "UPDATE products SET stock = COALESCE(stock, 0) + :quantity "
            + "WHERE id = :id AND :quantity > 0", nativeQuery = true)
    int restoreStock(@Param("id") Long id, @Param("quantity") int quantity);

    // Customer search: always active-only and combines keyword with category.
    @Query("SELECT p FROM Product p LEFT JOIN p.category c " +
            "WHERE p.isActive = true " +
            "AND (:categoryId IS NULL OR c.id = :categoryId) " +
            "AND (:keyword IS NULL OR LOWER(p.name) LIKE LOWER(CONCAT('%', :keyword, '%')) " +
            "OR LOWER(p.description) LIKE LOWER(CONCAT('%', :keyword, '%')) " +
            "OR LOWER(c.name) LIKE LOWER(CONCAT('%', :keyword, '%'))) " +
            "ORDER BY p.id DESC")
    List<Product> searchVisible(@Param("categoryId") Long categoryId, @Param("keyword") String keyword);
}
