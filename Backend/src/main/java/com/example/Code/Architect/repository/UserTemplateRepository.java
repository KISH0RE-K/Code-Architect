package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.UserTemplate;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserTemplateRepository extends JpaRepository<UserTemplate, Long> {

    List<UserTemplate> findByUserIdOrderByCreatedAtDesc(Long userId);

    Optional<UserTemplate> findByIdAndUserId(Long id, Long userId);

    long countByUserId(Long userId);
}