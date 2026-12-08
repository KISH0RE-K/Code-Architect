package com.example.Code.Architect.service;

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
 * Project sharing. The owner can invite registered users as EDITOR (edit files,
 * use the assistant) or VIEWER (read-only). GitHub/Vercel actions, generation,
 * rename and delete stay owner-only because they use the owner's credentials.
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
    private final String frontendUrl;

    public ProjectMemberService(
            ProjectRepository projectRepository,
            ProjectMemberRepository memberRepository,
            UserRepository userRepository,
            CurrentUserProvider currentUserProvider,
            MailService mailService,
            @Value("${codearchitect.frontend-url:http://localhost:5173}") String frontendUrl) {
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

        List<Map<String, Object>> rows = new ArrayList<>();
        userRepository.findById(project.getUserId())
                .ifPresent(owner -> rows.add(row(owner, "OWNER", me)));
        for (ProjectMember member : memberRepository.findByProjectIdOrderByCreatedAtAsc(projectId)) {
            userRepository.findById(member.getUserId())
                    .ifPresent(user -> rows.add(row(user, member.getRole(), me)));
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
        }
        member.setRole(normalizedRole);
        memberRepository.save(member);

        if (isNew) {
            String inviter = userRepository.findById(project.getUserId()).map(User::getName).orElse("A teammate");
            try {
                mailService.send(invitee.getEmail(), inviter + " shared \"" + project.getName() + "\" with you",
                        inviter + " gave you " + normalizedRole.toLowerCase() + " access to the Code Architect project \""
                                + project.getName() + "\".\n\nOpen it: " + frontendUrl + "/projects/" + projectId
                                + "\n\n— Code Architect");
            } catch (RuntimeException ignored) {
                // Sharing must not fail because the courtesy email could not be sent.
            }
        }
        return list(projectId);
    }

    @Transactional
    public List<Map<String, Object>> changeRole(Long projectId, Long userId, String role) {
        requireOwner(projectId);
        ProjectMember member = memberRepository.findByProjectIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Collaborator not found"));
        member.setRole(validateRole(role));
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

    private static Map<String, Object> row(User user, String role, Long me) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("userId", user.getId());
        row.put("name", user.getName());
        row.put("email", user.getEmail());
        row.put("role", role);
        row.put("you", user.getId().equals(me));
        return row;
    }
}
