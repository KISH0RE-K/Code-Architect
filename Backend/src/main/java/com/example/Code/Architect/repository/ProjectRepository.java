
package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.Project;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    // ----- Owned projects (trashed projects excluded) -----

    @Query("select p from Project p where p.userId = :userId and p.deletedAt is null order by p.createdAt desc")
    List<Project> findByUserIdOrderByCreatedAtDesc(@Param("userId") Long userId);

    @Query("select p from Project p where p.userId = :userId and p.deletedAt is null")
    List<Project> findByUserId(@Param("userId") Long userId);

    @Query("select p from Project p where p.id = :id and p.userId = :userId and p.deletedAt is null")
    Optional<Project> findByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);

    // ----- Trash -----

    @Query("select p from Project p where p.userId = :userId and p.deletedAt is not null order by p.deletedAt desc")
    List<Project> findTrash(@Param("userId") Long userId);

    @Query("select p from Project p where p.id = :id and p.userId = :userId and p.deletedAt is not null")
    Optional<Project> findTrashedByIdAndUserId(
            @Param("id") Long id,
            @Param("userId") Long userId
    );

    @Query("select p from Project p where p.deletedAt is not null and p.deletedAt < :cutoff")
    List<Project> findTrashedBefore(@Param("cutoff") java.time.Instant cutoff);

    // ----- Unique project name across owned + accepted shared projects (case-insensitive) -----

    @Query("select count(p) from Project p where lower(trim(p.name)) = lower(:name) "
            + "and p.id <> :excludeId and p.deletedAt is null "
            + "and (p.userId = :userId or exists "
            + "(select m.id from ProjectMember m where m.projectId = p.id and m.userId = :userId and m.status = 'ACCEPTED'))")
    long countVisibleByName(
            @Param("userId") Long userId,
            @Param("name") String name,
            @Param("excludeId") Long excludeId
    );

    // ----- Team access (owner, or an accepted ProjectMember row) -----

    @Query("select p from Project p where p.id = :id and p.deletedAt is null and (p.userId = :userId or exists "
            + "(select m.id from ProjectMember m where m.projectId = p.id and m.userId = :userId and m.status = 'ACCEPTED'))")
    Optional<Project> findReadableById(
            @Param("id") Long id,
            @Param("userId") Long userId
    );

    @Query("select p from Project p where p.id = :id and p.deletedAt is null and (p.userId = :userId or exists "
            + "(select m.id from ProjectMember m where m.projectId = p.id and m.userId = :userId and m.role = 'EDITOR' and m.status = 'ACCEPTED'))")
    Optional<Project> findWritableById(
            @Param("id") Long id,
            @Param("userId") Long userId
    );

    @Query("select p from Project p, ProjectMember m where m.projectId = p.id and m.userId = :userId and m.status = 'ACCEPTED' and p.deletedAt is null "
            + "order by p.createdAt desc")
    List<Project> findSharedWith(@Param("userId") Long userId);

    @Query("select m.projectId, m.role from ProjectMember m where m.userId = :userId and m.status = 'ACCEPTED'")
    List<Object[]> findMemberRoles(@Param("userId") Long userId);

    // [projectId, collaboratorCount] for active projects owned by this user.
    @Query("select m.projectId, count(m.id) from ProjectMember m, Project p "
            + "where m.projectId = p.id and p.userId = :userId and p.deletedAt is null group by m.projectId")
    List<Object[]> countMembersOfOwnedProjects(@Param("userId") Long userId);

    @Query("select count(m.id) from ProjectMember m where m.projectId = :projectId")
    long countMembers(@Param("projectId") Long projectId);

    @Modifying
    @Query("delete from ProjectEnvVar e where e.projectId = :projectId")
    void deleteEnvVarsOfProject(@Param("projectId") Long projectId);

    @Query("select pin.projectId from ProjectPin pin where pin.userId = :userId")
    List<Long> findPinnedProjectIds(@Param("userId") Long userId);

    @Modifying
    @Query("delete from ProjectPin pin where pin.projectId = :projectId")
    void deletePinsOfProject(@Param("projectId") Long projectId);

    @Modifying
    @Query("delete from ProjectMember m where m.projectId = :projectId")
    void deleteMembersOfProject(@Param("projectId") Long projectId);

    @Modifying
    @Query("delete from FileVersion v where v.projectId = :projectId")
    void deleteVersionsOfProject(@Param("projectId") Long projectId);

    // ----- Vercel deployment state -----

    @Modifying
    @Transactional
    @Query("update Project p set "
            + "p.vercelStatus = :status, "
            + "p.vercelProjectName = coalesce(:projectName, p.vercelProjectName), "
            + "p.vercelDeploymentId = coalesce(:deploymentId, p.vercelDeploymentId), "
            + "p.liveUrl = coalesce(:liveUrl, p.liveUrl), "
            + "p.vercelErrorMessage = :errorMessage "
            + "where p.id = :projectId")
    void updateVercelState(
            @Param("projectId") Long projectId,
            @Param("status") String status,
            @Param("projectName") String projectName,
            @Param("deploymentId") String deploymentId,
            @Param("liveUrl") String liveUrl,
            @Param("errorMessage") String errorMessage
    );

    // ----- Render deployment state -----

    @Modifying
    @Transactional
    @Query("update Project p set "
            + "p.renderStatus = :status, "
            + "p.renderServiceId = coalesce(:serviceId, p.renderServiceId), "
            + "p.renderServiceName = coalesce(:serviceName, p.renderServiceName), "
            + "p.renderDeploymentId = coalesce(:deploymentId, p.renderDeploymentId), "
            + "p.renderLiveUrl = coalesce(:liveUrl, p.renderLiveUrl), "
            + "p.renderBranch = coalesce(:branch, p.renderBranch), "
            + "p.renderCommitSha = coalesce(:commitSha, p.renderCommitSha), "
            + "p.renderDeployedAt = coalesce(:deployedAt, p.renderDeployedAt), "
            + "p.renderErrorMessage = :errorMessage "
            + "where p.id = :projectId")
    void updateRenderState(
            @Param("projectId") Long projectId,
            @Param("status") String status,
            @Param("serviceId") String serviceId,
            @Param("serviceName") String serviceName,
            @Param("deploymentId") String deploymentId,
            @Param("liveUrl") String liveUrl,
            @Param("branch") String branch,
            @Param("commitSha") String commitSha,
            @Param("deployedAt") String deployedAt,
            @Param("errorMessage") String errorMessage
    );
}
