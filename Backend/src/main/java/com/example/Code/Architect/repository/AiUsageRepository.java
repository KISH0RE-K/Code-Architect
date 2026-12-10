package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.AiUsage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface AiUsageRepository extends JpaRepository<AiUsage, Long> {

    Optional<AiUsage> findByUserIdAndDay(Long userId, LocalDate day);

    List<AiUsage> findByUserIdAndDayGreaterThanEqualOrderByDayAsc(Long userId, LocalDate from);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
@Query("DELETE FROM AiUsage a WHERE a.userId = :userId")
int deleteAllByUserId(@Param("userId") Long userId);
}
