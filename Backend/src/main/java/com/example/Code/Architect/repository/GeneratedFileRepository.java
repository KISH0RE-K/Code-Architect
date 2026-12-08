package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.GeneratedFile;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface GeneratedFileRepository extends JpaRepository<GeneratedFile, Long> {

    List<GeneratedFile> findByProjectId(Long projectId);

    Optional<GeneratedFile> findByProjectIdAndFilePath(Long projectId, String filePath);

    void deleteByProjectId(Long projectId);
}