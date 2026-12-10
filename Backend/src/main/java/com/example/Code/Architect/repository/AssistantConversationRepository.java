package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.AssistantConversation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface AssistantConversationRepository extends JpaRepository<AssistantConversation, Long> {
    Optional<AssistantConversation> findByProjectIdAndUserId(Long projectId, Long userId);
    void deleteByProjectIdAndUserId(Long projectId, Long userId);
}
