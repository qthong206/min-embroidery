package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.OtpToken;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface OtpTokenRepository extends JpaRepository<OtpToken, Long> {
    Optional<OtpToken> findTopByEmailAndCodeAndUsedFalseOrderByExpiredAtDesc(String email, String code);
}