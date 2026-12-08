package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.AuthToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface AuthTokenRepository extends JpaRepository<AuthToken, Long> {

    Optional<AuthToken> findByTokenHashAndType(String tokenHash, AuthToken.Type type);

    Optional<AuthToken> findTopByUserIdAndTypeOrderByCreatedAtDesc(Long userId, AuthToken.Type type);

    // Invalidate older outstanding tokens so only the newest link works.
    @Modifying
    @Query("update AuthToken t set t.usedAt = :now where t.user.id = :userId and t.type = :type and t.usedAt is null")
    int invalidateOutstanding(@Param("userId") Long userId, @Param("type") AuthToken.Type type, @Param("now") Instant now);
}
