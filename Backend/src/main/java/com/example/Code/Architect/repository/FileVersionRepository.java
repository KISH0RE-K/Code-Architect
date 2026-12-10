
package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.FileVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FileVersionRepository extends JpaRepository<FileVersion, Long> {

    List<FileVersion> findByFileIdOrderByCreatedAtDesc(Long fileId);

    List<FileVersion> findByProjectIdOrderByCreatedAtDesc(Long projectId);

    Optional<FileVersion> findByIdAndProjectId(Long id, Long projectId);
}
