
package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.ProjectActivityLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProjectActivityLogRepository
        extends JpaRepository<ProjectActivityLog, Long> {

    List<ProjectActivityLog> findTop200ByProjectIdOrderByCreatedAtDesc(
            Long projectId
    );

    boolean existsByHistoricalKey(String historicalKey);
}
