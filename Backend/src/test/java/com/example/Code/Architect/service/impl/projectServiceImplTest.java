
package com.example.Code.Architect.service.impl;

import com.example.Code.Architect.dto.request.ProjectRequestDTO;
import com.example.Code.Architect.dto.response.GeneratedFileDTO;
import com.example.Code.Architect.dto.response.GenerationResponseDTO;
import com.example.Code.Architect.dto.response.ProjectResponseDTO;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.entity.ProjectConfig;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.ProjectConfigRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.repository.TestRunRepository;
import com.example.Code.Architect.repository.UserRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.GeminiCodeService;
import com.example.Code.Architect.service.NotificationService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProjectServiceImplTest {

    @Mock
    private ProjectRepository projectRepository;

    @Mock
    private CurrentUserProvider currentUserProvider;

    @Mock
    private ProjectConfigRepository projectConfigRepository;

    @Mock
    private GeneratedFileRepository generatedFileRepository;

    @Mock
    private GeminiCodeService geminiCodeService;

    @Mock
    private TestRunRepository testRunRepository;

    @Mock
    private NotificationService notificationService;

    @Mock
    private UserRepository userRepository;

    private ProjectServiceImpl projectService;

    @BeforeEach
    void setUp() {

        PlatformTransactionManager noOpTxManager =
                new PlatformTransactionManager() {

                    @Override
                    public TransactionStatus getTransaction(
                            TransactionDefinition def) {
                        return new SimpleTransactionStatus();
                    }

                    @Override
                    public void commit(TransactionStatus status) {
                    }

                    @Override
                    public void rollback(TransactionStatus status) {
                    }
                };

        projectService = new ProjectServiceImpl(
                projectRepository,
                currentUserProvider,
                projectConfigRepository,
                generatedFileRepository,
                geminiCodeService,
                testRunRepository,
                notificationService,
                new TransactionTemplate(noOpTxManager),
                userRepository
        );
    }

    private ProjectConfig createConfig(Long projectId) {

        return new ProjectConfig(
                projectId,
                "Web",
                "MVC",
                "Spring Boot",
                "React",
                "MySQL"
        );
    }

    @Test
    void testCreateProjectAssignsCurrentUser() {

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);

        when(projectRepository.save(any(Project.class)))
                .thenAnswer(inv -> {
                    Project project = inv.getArgument(0);
                    project.setId(10L);
                    return project;
                });

        ProjectResponseDTO result = projectService.createProject(
                new ProjectRequestDTO("ShopApp", "Store app")
        );

        assertEquals(10L, result.getId());
        assertEquals("ShopApp", result.getName());
        assertEquals("CREATED", result.getStatus());
    }

    @Test
    void testGetProjectThrowsWhenNotOwnedOrMissing() {

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);

        when(projectRepository.findByIdAndUserId(99L, 1L))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> projectService.getProjectById(99L)
        );
    }

    @Test
    void testDuplicateProjectCopiesConfigurationAndGeneratedFilesToNewProject() {

        Project original = new Project(1L, "ShopApp", "Store app");

        original.setId(5L);
        original.setStatus("GENERATED");
        original.setGenerationProgress(100);
        original.setGenerationStage("COMPLETED");
        original.setTotalFiles(1);
        original.setGeneratedFiles(1);

        ProjectConfig config = createConfig(5L);

        GeneratedFile file = new GeneratedFile(
                5L,
                "src/App.jsx",
                "jsx",
                "export default function App() {}"
        );

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);

        when(projectRepository.findByIdAndUserId(5L, 1L))
                .thenReturn(Optional.of(original));

        when(projectRepository.save(any(Project.class)))
                .thenAnswer(invocation -> {
                    Project saved = invocation.getArgument(0);
                    saved.setId(15L);
                    return saved;
                });

        when(projectConfigRepository.findByProjectId(5L))
                .thenReturn(Optional.of(config));

        when(generatedFileRepository.findByProjectId(5L))
                .thenReturn(List.of(file));

        ProjectResponseDTO result = projectService.duplicateProject(5L);

        assertEquals(15L, result.getId());
        assertEquals("Copy of ShopApp", result.getName());

        verify(projectConfigRepository).save(argThat(copy ->
                copy.getProjectId().equals(15L)
                        && "Spring Boot".equals(copy.getBackendFramework())
                        && "React".equals(copy.getFrontendFramework())
        ));

        verify(generatedFileRepository).saveAll(argThat(files -> {

            if (files == null) {
                return false;
            }

            var iterator = files.iterator();

            if (!iterator.hasNext()) {
                return false;
            }

            GeneratedFile copiedFile = iterator.next();

            return !iterator.hasNext()
                    && copiedFile.getProjectId().equals(15L)
                    && "src/App.jsx".equals(copiedFile.getFilePath())
                    && "export default function App() {}".equals(
                            copiedFile.getFileContent()
                    );
        }));
    }

    @Test
           void testDeleteProjectMovesToTrash() {

        Project project = new Project(1L, "ShopApp", "Store app");
        project.setId(5L);

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);
        when(projectRepository.findByIdAndUserId(5L, 1L)).thenReturn(Optional.of(project));

        projectService.deleteProject(5L);

        assertNotNull(project.getDeletedAt());
        verify(projectRepository).save(project);
        verify(projectRepository, never()).delete(any(Project.class));
    }

    @Test
    void testPermanentDeleteCascadesAllChildTables() {

        Project project = new Project(1L, "ShopApp", "Store app");
        project.setId(5L);
        project.setDeletedAt(java.time.Instant.now());

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);
        when(projectRepository.findTrashedByIdAndUserId(5L, 1L)).thenReturn(Optional.of(project));

        projectService.permanentlyDeleteProject(5L);

        verify(testRunRepository).deleteByProjectId(5L);
        verify(generatedFileRepository).deleteByProjectId(5L);
        verify(projectConfigRepository).deleteByProjectId(5L);
        verify(projectRepository).delete(project);
    }

    @Test
    void testGenerateCodeSavesValidFilesAndMarksGenerated() {

        Project project = new Project(1L, "ShopApp", "Store app");
        project.setId(1L);

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);

        when(projectRepository.findByIdAndUserId(1L, 1L))
                .thenReturn(Optional.of(project));

        when(projectRepository.findById(1L))
                .thenReturn(Optional.of(project));

        when(projectConfigRepository.findByProjectId(1L))
                .thenReturn(Optional.of(createConfig(1L)));

        when(geminiCodeService.generateCode(
                eq(project),
                any(ProjectConfig.class),
                any()
        )).thenReturn(List.of(
                new GeneratedFileDTO(
                        "README.md",
                        "# ShopApp",
                        "md"
                )
        ));

        when(generatedFileRepository.save(any(GeneratedFile.class)))
                .thenAnswer(inv -> {
                    GeneratedFile generatedFile = inv.getArgument(0);
                    generatedFile.setId(100L);
                    return generatedFile;
                });

        GenerationResponseDTO response =
                projectService.generateCode(1L);

        assertNotNull(response);
        assertEquals("GENERATED", response.getStatus());
        assertEquals(1, response.getFilesGenerated());
        assertEquals("GENERATED", project.getStatus());

        verify(testRunRepository).deleteByProjectId(1L);
        verify(generatedFileRepository).deleteByProjectId(1L);
    }

    @Test
    void testGenerateCodeRejectsTraversalPathAndMarksFailed() {

        Project project = new Project(1L, "ShopApp", "Store app");
        project.setId(1L);

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);

        when(projectRepository.findByIdAndUserId(1L, 1L))
                .thenReturn(Optional.of(project));

        when(projectRepository.findById(1L))
                .thenReturn(Optional.of(project));

        when(projectConfigRepository.findByProjectId(1L))
                .thenReturn(Optional.of(createConfig(1L)));

        when(geminiCodeService.generateCode(
                eq(project),
                any(ProjectConfig.class),
                any()
        )).thenReturn(List.of(
                new GeneratedFileDTO(
                        "../../etc/passwd",
                        "bad",
                        "text"
                )
        ));

        IllegalStateException exception = assertThrows(
                IllegalStateException.class,
                () -> projectService.generateCode(1L)
        );

        assertInstanceOf(
                IllegalArgumentException.class,
                exception.getCause()
        );

        assertEquals("FAILED", project.getStatus());

        verify(
                generatedFileRepository,
                never()
        ).deleteByProjectId(any());
    }

    @Test
    void testGenerateCodeMarksFailedWhenGeminiThrows() {

        Project project = new Project(1L, "ShopApp", "Store app");
        project.setId(1L);

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);

        when(projectRepository.findByIdAndUserId(1L, 1L))
                .thenReturn(Optional.of(project));

        when(projectConfigRepository.findByProjectId(1L))
                .thenReturn(Optional.of(createConfig(1L)));

        when(geminiCodeService.generateCode(
                eq(project),
                any(ProjectConfig.class),
                any()
        )).thenThrow(
                new IllegalStateException("Gemini API error")
        );

        assertThrows(
                IllegalStateException.class,
                () -> projectService.generateCode(1L)
        );

        assertEquals("FAILED", project.getStatus());

        verify(
                generatedFileRepository,
                never()
        ).deleteByProjectId(any());
    }
}
