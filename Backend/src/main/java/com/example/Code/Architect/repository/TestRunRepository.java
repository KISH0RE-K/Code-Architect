package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.TestRun;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TestRunRepository extends JpaRepository<TestRun, Long> {

    List<TestRun> findByProjectIdOrderByCreatedAtDesc(Long projectId);

    void deleteByProjectId(Long projectId);

    java.util.Optional<TestRun> findFirstByProjectIdOrderByCreatedAtDesc(Long projectId);
}