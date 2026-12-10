package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.ProjectEnvVar;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProjectEnvVarRepository extends JpaRepository<ProjectEnvVar, Long> {

    List<ProjectEnvVar> findByProjectIdOrderByVarKeyAsc(Long projectId);

    List<ProjectEnvVar> findByProjectIdAndTarget(Long projectId, String target);

    Optional<ProjectEnvVar> findByIdAndProjectId(Long id, Long projectId);

    Optional<ProjectEnvVar> findByProjectIdAndVarKeyAndTarget(Long projectId, String varKey, String target);

    long countByProjectId(Long projectId);
}