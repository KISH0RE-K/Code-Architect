package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.request.FileCreateRequestDTO;
import com.example.Code.Architect.dto.request.FileUpdateRequestDTO;
import com.example.Code.Architect.dto.request.ProjectRequestDTO;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.entity.ProjectMember;
import com.example.Code.Architect.entity.User;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.*;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.impl.GitHubIntegrationServiceImpl;
import com.example.Code.Architect.service.impl.ProjectServiceImpl;
import com.example.Code.Architect.service.impl.RenderIntegrationServiceImpl;
import com.example.Code.Architect.service.impl.VercelIntegrationServiceImpl;
import com.example.Code.Architect.service.impl.WorkspaceFileServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.function.Executable;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Owner / Editor / Viewer / Outsider against every guarded action. Forbidden = 403, hidden = 404. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ProjectMemberServiceTest {

    private static final long PROJECT = 1L;
    private static final long OWNER = 10L;
    private static final long EDITOR = 20L;
    private static final long VIEWER = 30L;
    private static final long OUTSIDER = 40L;

    @Mock private ProjectRepository projectRepository;
    @Mock private GeneratedFileRepository generatedFileRepository;
    @Mock private CurrentUserProvider currentUser;
    @Mock private NotificationService notificationService;
    @Mock private FileVersionRepository fileVersionRepository;
    @Mock private ProjectActivityLogService activityLogService;
    @Mock private UserRepository userRepository;
    @Mock private ProjectMemberRepository memberRepository;
    @Mock private MailService mailService;
    @Mock private UserCredentialsService credentialsService;
    @Mock private DeploymentAlertService alertService;
    @Mock private ProjectConfigRepository projectConfigRepository;
    @Mock private GeminiCodeService geminiCodeService;
    @Mock private TestRunRepository testRunRepository;

    private Project project;
    private WorkspaceFileServiceImpl files;
    private ProjectServiceImpl projects;
    private ProjectMemberService members;
    private GitHubIntegrationServiceImpl github;
    private VercelIntegrationServiceImpl vercel;
    private RenderIntegrationServiceImpl render;

    @BeforeEach
    void setUp() {
        project = new Project(OWNER, "EcoCart", "Store");
        project.setId(PROJECT);

        files = new WorkspaceFileServiceImpl(projectRepository, generatedFileRepository, currentUser,
                notificationService, fileVersionRepository, activityLogService, userRepository);
        projects = new ProjectServiceImpl(projectRepository, currentUser, projectConfigRepository,
                generatedFileRepository, geminiCodeService, testRunRepository, notificationService,
                mock(TransactionTemplate.class), userRepository);
        members = new ProjectMemberService(projectRepository, memberRepository, userRepository,
                currentUser, mailService, notificationService, "http://localhost:5173");
        github = new GitHubIntegrationServiceImpl(projectRepository, generatedFileRepository,
                currentUser, credentialsService);
        vercel = new VercelIntegrationServiceImpl(projectRepository, generatedFileRepository,
                currentUser, credentialsService, alertService);
        render = new RenderIntegrationServiceImpl(projectRepository, generatedFileRepository,
                currentUser, credentialsService);
    }

    private void actAs(long userId) {
        boolean owner = userId == OWNER;
        boolean editor = userId == EDITOR;
        boolean viewer = userId == VIEWER;
        when(currentUser.getCurrentUserId()).thenReturn(userId);
        when(projectRepository.findByIdAndUserId(PROJECT, userId))
                .thenReturn(owner ? Optional.of(project) : Optional.empty());
        when(projectRepository.findReadableById(PROJECT, userId))
                .thenReturn(owner || editor || viewer ? Optional.of(project) : Optional.empty());
        when(projectRepository.findWritableById(PROJECT, userId))
                .thenReturn(owner || editor ? Optional.of(project) : Optional.empty());
    }

    private static void assertForbidden(Executable action) {
        ResponseStatusException ex = assertThrows(ResponseStatusException.class, action);
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    private static void assertHidden(Executable action) {
        assertThrows(ResourceNotFoundException.class, action);
    }

    private GeneratedFile file() {
        GeneratedFile file = new GeneratedFile(PROJECT, "README.md", "md", "# hi");
        file.setId(5L);
        when(generatedFileRepository.findById(5L)).thenReturn(Optional.of(file));
        when(generatedFileRepository.save(any(GeneratedFile.class))).thenAnswer(i -> i.getArgument(0));
        return file;
    }

    private static FileCreateRequestDTO createRequest() {
        FileCreateRequestDTO request = new FileCreateRequestDTO();
        request.setFilePath("src/new.txt");
        return request;
    }

    // ---------- files: view / edit ----------

    @Test
    void ownerAndEditorCanViewAndEditFiles() {
        file();
        for (long user : new long[]{OWNER, EDITOR}) {
            actAs(user);
            assertDoesNotThrow(() -> files.getFileContent(PROJECT, 5L));
            assertDoesNotThrow(() -> files.updateFileContent(PROJECT, 5L, new FileUpdateRequestDTO("# edited " + user)));
        }
    }

    @Test
    void viewerCanViewButNotEditCreateDeleteOrRestore() {
        file();
        actAs(VIEWER);
        assertDoesNotThrow(() -> files.getFileContent(PROJECT, 5L));
        assertForbidden(() -> files.updateFileContent(PROJECT, 5L, new FileUpdateRequestDTO("x")));
        assertForbidden(() -> files.createFile(PROJECT, createRequest()));
        assertForbidden(() -> files.deleteFile(PROJECT, 5L));
        assertForbidden(() -> files.restoreVersion(PROJECT, 5L, 1L));
    }

    @Test
    void outsiderCannotSeeProjectFiles() {
        file();
        actAs(OUTSIDER);
        assertHidden(() -> files.getFileContent(PROJECT, 5L));
        assertHidden(() -> files.updateFileContent(PROJECT, 5L, new FileUpdateRequestDTO("x")));
        assertHidden(() -> files.deleteFile(PROJECT, 5L));
    }

    // ---------- rename / delete / generate: owner only ----------

    @Test
    void renameDeleteAndGenerateAreOwnerOnly() {
        ProjectRequestDTO rename = new ProjectRequestDTO();
        rename.setName("Renamed");
        for (long user : new long[]{EDITOR, VIEWER, OUTSIDER}) {
            actAs(user);
            assertHidden(() -> projects.updateProject(PROJECT, rename));
            assertHidden(() -> projects.deleteProject(PROJECT));
            assertHidden(() -> projects.duplicateProject(PROJECT));
            assertHidden(() -> projects.generateCode(PROJECT));
        }
    }

    // ---------- GitHub push / deploy: owner only ----------

    @Test
    void githubPushAndDeployAreOwnerOnly() {
        for (long user : new long[]{EDITOR, VIEWER, OUTSIDER}) {
            actAs(user);
            assertHidden(() -> github.pushProjectToGitHub(PROJECT, null));
            assertHidden(() -> vercel.deployProject(PROJECT, null));
            assertHidden(() -> render.deployProject(PROJECT, null));
            assertHidden(() -> vercel.listDeployments(PROJECT));
            assertHidden(() -> render.listDeployments(PROJECT));
        }
    }

    // ---------- sharing: owner only; leave: anyone with access ----------

    @Test
    void onlyOwnerCanShareOrChangeRoles() {
        for (long user : new long[]{EDITOR, VIEWER}) {
            actAs(user);
            assertForbidden(() -> members.invite(PROJECT, "x@y.z", "EDITOR"));
            assertForbidden(() -> members.changeRole(PROJECT, VIEWER, "EDITOR"));
        }
        actAs(OUTSIDER);
        assertHidden(() -> members.invite(PROJECT, "x@y.z", "EDITOR"));
        assertHidden(() -> members.list(PROJECT));
    }

    @Test
    void ownerCanShare() {
        actAs(OWNER);
        User invitee = new User();
        invitee.setId(99L);
        invitee.setEmail("x@y.z");
        invitee.setEmailVerified(true);
        when(userRepository.findByEmail("x@y.z")).thenReturn(Optional.of(invitee));
        when(memberRepository.findByProjectIdAndUserId(PROJECT, 99L)).thenReturn(Optional.empty());

        assertDoesNotThrow(() -> members.invite(PROJECT, "x@y.z", "EDITOR"));
        verify(memberRepository).save(any(ProjectMember.class));
    }

    @Test
    void collaboratorCanLeaveButCannotRemoveOthers() {
        ProjectMember self = new ProjectMember();
        self.setProjectId(PROJECT);
        self.setUserId(VIEWER);
        when(memberRepository.findByProjectIdAndUserId(PROJECT, VIEWER)).thenReturn(Optional.of(self));

        actAs(VIEWER);
        assertDoesNotThrow(() -> members.remove(PROJECT, VIEWER));
        verify(memberRepository).delete(self);
        assertForbidden(() -> members.remove(PROJECT, EDITOR));

        actAs(EDITOR);
        assertForbidden(() -> members.remove(PROJECT, VIEWER));
    }
}