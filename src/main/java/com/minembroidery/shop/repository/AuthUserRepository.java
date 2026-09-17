package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.User;
import jakarta.persistence.LockModeType;
import org.springframework.context.annotation.Profile;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import java.util.Optional;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

/** New-schema operations only. Legacy Firebase continues to use UserRepository. */
@Profile("auth-mvp")
public interface AuthUserRepository extends Repository<User, Long> {
    @Transactional
    default int incrementTokenVersion(Long id) {
        return incrementTokenVersionAt(id, LocalDateTime.now(ZoneOffset.UTC));
    }

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Transactional
    @Query("update User u set u.tokenVersion = u.tokenVersion + 1, u.updatedAt = :updatedAt where u.id = :id")
    int incrementTokenVersionAt(@Param("id") Long id, @Param("updatedAt") LocalDateTime updatedAt);

    /** Caller must hold a transaction covering challenge lookup and consumption. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.email = :email")
    Optional<User> findByEmailForUpdate(@Param("email") String email);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.firebaseUid = :uid")
    Optional<User> findByFirebaseUidForUpdate(@Param("uid") String uid);
}
