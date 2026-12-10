package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.ProjectPin;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ProjectPinRepository extends JpaRepository<ProjectPin, Long> {

    Optional<ProjectPin> findByUserIdAndProjectId(Long userId, Long projectId);
}