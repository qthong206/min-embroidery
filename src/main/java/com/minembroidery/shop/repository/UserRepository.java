package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.User;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long>, JpaSpecificationExecutor<User> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    Optional<User> findByFirebaseUid(String firebaseUid);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.id = :id")
    Optional<User> findByIdWithLock(@Param("id") Long id);

    @Query("SELECT COUNT(u.id) FROM User u WHERE u.role = com.minembroidery.shop.entity.User.Role.USER AND u.createdAt >= :start AND u.createdAt <= :end")
    Long countNewCustomersBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);
}