package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.Project;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    // Fetch projects with the newest creation date first
    List<Project> findByUserIdOrderByCreatedAtDesc(Long userId);

    // Keep the existing method for other backend operations
    List<Project> findByUserId(Long userId);

    Optional<Project> findByIdAndUserId(Long id, Long userId);

    // ----- Team access (owner, or a ProjectMember row) -----

    @Query("select p from Project p where p.id = :id and (p.userId = :userId or exists "
            + "(select m.id from ProjectMember m where m.projectId = p.id and m.userId = :userId))")
    Optional<Project> findReadableById(@Param("id") Long id, @Param("userId") Long userId);

    @Query("select p from Project p where p.id = :id and (p.userId = :userId or exists "
            + "(select m.id from ProjectMember m where m.projectId = p.id and m.userId = :userId and m.role = 'EDITOR'))")
    Optional<Project> findWritableById(@Param("id") Long id, @Param("userId") Long userId);

    @Query("select p from Project p, ProjectMember m where m.projectId = p.id and m.userId = :userId "
            + "order by p.createdAt desc")
    List<Project> findSharedWith(@Param("userId") Long userId);

    @Query("select m.projectId, m.role from ProjectMember m where m.userId = :userId")
    List<Object[]> findMemberRoles(@Param("userId") Long userId);

    @Modifying
    @Query("delete from ProjectMember m where m.projectId = :projectId")
    void deleteMembersOfProject(@Param("projectId") Long projectId);

    @Modifying
    @Query("delete from FileVersion v where v.projectId = :projectId")
    void deleteVersionsOfProject(@Param("projectId") Long projectId);
}