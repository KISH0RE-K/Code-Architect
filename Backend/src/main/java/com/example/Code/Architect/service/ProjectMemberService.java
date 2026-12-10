package com.example.Code.Architect.service;

import com.example.Code.Architect.constants.ProjectStatus;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.entity.ProjectMember;
import com.example.Code.Architect.entity.User;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.ProjectMemberRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.repository.UserRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Project sharing. The owner invites registered users as EDITOR or VIEWER; the invitee
 * must accept before getting access. GitHub/Vercel actions, generation, rename and delete
 * stay owner-only because they use the owner's credentials.
 */
@Service
public class ProjectMemberService {

    private static final Set<String> ROLES = Set.of(ProjectMember.EDITOR, ProjectMember.VIEWER);
    private static final int MAX_MEMBERS = 25;

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository memberRepository;
    private final UserRepository userRepository;
    private final CurrentUserProvider currentUserProvider;
    private final MailService mailService;
    private final NotificationService notificationService;
    private final String frontendUrl;

    public ProjectMemberService(
            ProjectRepository projectRepository,
            ProjectMemberRepository memberRepository,
            UserRepository userRepository,
            CurrentUserProvider currentUserProvider,
            MailService mailService,
            NotificationService notificationService,
            @Value("${codearchitect.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.notificationService = notificationService;
        this.projectRepository = projectRepository;
        this.memberRepository = memberRepository;
        this.userRepository = userRepository;
        this.currentUserProvider = currentUserProvider;
        this.mailService = mailService;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(Long projectId) {
        Long me = currentUserProvider.getCurrentUserId();
        Project project = projectRepository.findReadableById(projectId, me)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
        boolean isOwner = me.equals(project.getUserId());

        List<Map<String, Object>> rows = new ArrayList<>();
        userRepository.findById(project.getUserId())
                .ifPresent(owner -> rows.add(row(owner, "OWNER", me, ProjectMember.ACCEPTED)));
        for (ProjectMember member : memberRepository.findByProjectIdOrderByCreatedAtAsc(projectId)) {
            if (!isOwner && !ProjectMember.ACCEPTED.equals(member.getStatus())) continue;
            userRepository.findById(member.getUserId())
                    .ifPresent(user -> {
                        Map<String, Object> memberRow = row(user, member.getRole(), me, member.getStatus());
                        memberRow.put("editRequested", member.isEditRequested());
                        rows.add(memberRow);
                    });
        }
        return rows;
    }

    @Transactional
    public List<Map<String, Object>> invite(Long projectId, String email, String role) {
        Project project = requireOwner(projectId);
        String normalizedRole = validateRole(role);

        // Same message for unknown and unverified users: don't reveal who has an account.
        User invitee = userRepository.findByEmail(email == null ? "" : email.trim().toLowerCase())
                .filter(User::isEmailVerified)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "No verified Code Architect account uses that email. Ask them to sign up first."));

        if (invitee.getId().equals(project.getUserId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You already own this project.");
        }

        ProjectMember member = memberRepository.findByProjectIdAndUserId(projectId, invitee.getId())
                .orElse(null);
        boolean isNew = member == null;
        if (isNew) {
            if (memberRepository.findByProjectIdOrderByCreatedAtAsc(projectId).size() >= MAX_MEMBERS) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "A project can have at most " + MAX_MEMBERS + " collaborators.");
            }
            member = new ProjectMember();
            member.setProjectId(projectId);
            member.setUserId(invitee.getId());
            member.setStatus(ProjectMember.PENDING);
        }
        member.setRole(normalizedRole);
        memberRepository.save(member);

        if (isNew) {
            String inviter = userRepository.findById(project.getUserId()).map(User::getName).orElse("A teammate");
            try {
                notificationService.notifyUser(invitee.getId(), projectId, project.getName(),
                        "Project invitation",
                        inviter + " invited you to join \"" + project.getName() + "\" as "
                                + normalizedRole.toLowerCase() + ". Accept or decline from My Projects.");
            } catch (RuntimeException ignored) {
                // Sharing must not fail because the notification could not be saved.
            }
            try {
                mailService.send(invitee.getEmail(), inviter + " invited you to \"" + project.getName() + "\"",
                        inviter + " invited you to join the Code Architect project \"" + project.getName()
                                + "\" as " + normalizedRole.toLowerCase()
                                + ".\n\nAccept or decline: " + frontendUrl + "/projects"
                                + "\n\n— Code Architect");
            } catch (RuntimeException ignored) {
                // Sharing must not fail because the courtesy email could not be sent.
            }
        }
        return list(projectId);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> pendingInvitations() {
        Long me = currentUserProvider.getCurrentUserId();
        List<Map<String, Object>> rows = new ArrayList<>();
        for (ProjectMember member : memberRepository.findByUserIdAndStatus(me, ProjectMember.PENDING)) {
            Project project = projectRepository.findById(member.getProjectId())
                    .filter(p -> p.getDeletedAt() == null).orElse(null);
            if (project == null) continue;
            User owner = userRepository.findById(project.getUserId()).orElse(null);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("projectId", project.getId());
            row.put("projectName", project.getName());
            row.put("role", member.getRole());
            row.put("invitedBy", owner == null ? null : owner.getName());
            row.put("invitedByEmail", owner == null ? null : owner.getEmail());
            row.put("createdAt", member.getCreatedAt() == null ? null : member.getCreatedAt().toString());
            rows.add(row);
        }
        return rows;
    }

    @Transactional
    public void accept(Long projectId) {
        Long me = currentUserProvider.getCurrentUserId();
        ProjectMember member = pendingFor(projectId, me);
        member.setStatus(ProjectMember.ACCEPTED);
        memberRepository.save(member);
        projectRepository.findById(projectId).ifPresent(project ->
                notifyOwner(project, "Invitation accepted",
                        displayName(me) + " accepted your invitation to \"" + project.getName() + "\"."));
    }

    @Transactional
    public void decline(Long projectId) {
        Long me = currentUserProvider.getCurrentUserId();
        ProjectMember member = pendingFor(projectId, me);
        memberRepository.delete(member);
        projectRepository.findById(projectId).ifPresent(project ->
                notifyOwner(project, "Invitation declined",
                        displayName(me) + " declined your invitation to \"" + project.getName() + "\"."));
    }

    @Transactional
    public List<Map<String, Object>> changeRole(Long projectId, Long userId, String role) {
        requireOwner(projectId);
        ProjectMember member = memberRepository.findByProjectIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Collaborator not found"));
        member.setRole(validateRole(role));
        member.setEditRequested(false);
        memberRepository.save(member);
        return list(projectId);
    }

    /** The owner can remove anyone; a collaborator can remove themself (leave). */
    @Transactional
    public void remove(Long projectId, Long userId) {
        Long me = currentUserProvider.getCurrentUserId();
        Project project = projectRepository.findReadableById(projectId, me)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
        if (!me.equals(project.getUserId()) && !me.equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the project owner can remove collaborators.");
        }
        memberRepository.findByProjectIdAndUserId(projectId, userId).ifPresent(memberRepository::delete);
    }

    @Transactional
    public void requestEdit(Long projectId) {
        Long me = currentUserProvider.getCurrentUserId();
        Project project = projectRepository.findReadableById(projectId, me)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
        ProjectMember member = memberRepository.findByProjectIdAndUserId(projectId, me)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "You already own this project."));
        if (ProjectMember.EDITOR.equals(member.getRole())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You already have edit access.");
        }
        if (member.isEditRequested()) return;

        member.setEditRequested(true);
        memberRepository.save(member);
        notifyOwner(project, "Edit access requested",
                displayName(me) + " asked for edit access to \"" + project.getName() + "\".");
    }

    @Transactional
    public List<Map<String, Object>> transferOwnership(Long projectId, Long newOwnerId) {
        Project project = requireOwner(projectId);
        Long oldOwnerId = project.getUserId();

        if (newOwnerId == null || oldOwnerId.equals(newOwnerId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose another collaborator as the new owner.");
        }
        ProjectMember target = memberRepository.findByProjectIdAndUserId(projectId, newOwnerId)
                .filter(member -> ProjectMember.ACCEPTED.equals(member.getStatus()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "The new owner must be an accepted collaborator."));

        if (projectRepository.countVisibleByName(newOwnerId, project.getName(), projectId) > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The new owner already has a project with this name. Rename it first.");
        }

        memberRepository.delete(target);
        memberRepository.flush();

        project.setUserId(newOwnerId);

        // GitHub, Vercel and Render are connected to the old owner's accounts.
        project.setGithubUrl(null);
        project.setGithubStatus(ProjectStatus.GITHUB_NOT_CONNECTED);
        project.setVercelStatus(ProjectStatus.VERCEL_NOT_DEPLOYED);
        project.setVercelDeploymentId(null);
        project.setVercelProjectName(null);
        project.setVercelErrorMessage(null);
        project.setLiveUrl(null);
        project.setRenderStatus(ProjectStatus.RENDER_NOT_DEPLOYED);
        project.setRenderServiceId(null);
        project.setRenderServiceName(null);
        project.setRenderDeploymentId(null);
        project.setRenderLiveUrl(null);
        project.setRenderBranch(null);
        project.setRenderCommitSha(null);
        project.setRenderDeployedAt(null);
        project.setRenderErrorMessage(null);
        if (ProjectStatus.PUSHED.equals(project.getStatus()) || ProjectStatus.DEPLOYED.equals(project.getStatus())) {
            project.setStatus(ProjectStatus.GENERATED);
        }
        projectRepository.save(project);

        ProjectMember formerOwner = new ProjectMember();
        formerOwner.setProjectId(projectId);
        formerOwner.setUserId(oldOwnerId);
        formerOwner.setRole(ProjectMember.EDITOR);
        formerOwner.setStatus(ProjectMember.ACCEPTED);
        memberRepository.save(formerOwner);

        try {
            notificationService.notifyUser(newOwnerId, projectId, project.getName(), "Ownership transferred",
                    displayName(oldOwnerId) + " made you the owner of \"" + project.getName()
                            + "\". Reconnect GitHub and deployments from your own accounts.");
        } catch (RuntimeException ignored) {
            // Best-effort.
        }
        return list(projectId);
    }

    private ProjectMember pendingFor(Long projectId, Long userId) {
        return memberRepository.findByProjectIdAndUserId(projectId, userId)
                .filter(member -> ProjectMember.PENDING.equals(member.getStatus()))
                .orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));
    }

    private void notifyOwner(Project project, String title, String message) {
        try {
            notificationService.notifyUser(project.getUserId(), project.getId(), project.getName(), title, message);
        } catch (RuntimeException ignored) {
            // Notifications are best-effort.
        }
    }

    private String displayName(Long userId) {
        return userRepository.findById(userId).map(User::getName).orElse("A teammate");
    }

    private Project requireOwner(Long projectId) {
        Long me = currentUserProvider.getCurrentUserId();
        return projectRepository.findByIdAndUserId(projectId, me).orElseGet(() -> {
            projectRepository.findReadableById(projectId, me)
                    .orElseThrow(() -> new ResourceNotFoundException("Project not found with id: " + projectId));
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the project owner can manage sharing.");
        });
    }

    private static String validateRole(String role) {
        String value = role == null ? "" : role.trim().toUpperCase();
        if (!ROLES.contains(value)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role must be EDITOR or VIEWER.");
        }
        return value;
    }

    private static Map<String, Object> row(User user, String role, Long me, String status) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("userId", user.getId());
        row.put("name", user.getName());
        row.put("email", user.getEmail());
        row.put("role", role);
        row.put("status", status);
        row.put("you", user.getId().equals(me));
        return row;
    }
}