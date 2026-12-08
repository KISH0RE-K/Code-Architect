package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.ProjectConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface ProjectConfigRepository extends JpaRepository<ProjectConfig, Long> {
    Optional<ProjectConfig> findByProjectId(Long projectId);
    void deleteByProjectId(Long projectId);
}