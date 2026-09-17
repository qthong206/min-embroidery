package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.OtpToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import org.springframework.context.annotation.Profile;
import java.util.Optional;

@Profile("auth-mvp")
public interface OtpTokenRepository extends JpaRepository<OtpToken, Long> {
    @Modifying(flushAutomatically = true)
    @Query("update OtpToken o set o.consumedAt=:now where o.email=:email and o.purpose=:purpose and o.consumedAt is null")
    int consumeOpenVerification(@Param("email") String email, @Param("purpose") OtpToken.OtpPurpose purpose, @Param("now") LocalDateTime now);
    Optional<OtpToken> findTopByEmailAndPurposeOrderByCreatedAtDescIdDesc(
            String email, OtpToken.OtpPurpose purpose);
}
