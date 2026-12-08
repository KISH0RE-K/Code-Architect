
package com.example.Code.Architect.service.impl;

import com.example.Code.Architect.dto.request.FileCreateRequestDTO;
import com.example.Code.Architect.dto.request.FileUpdateRequestDTO;
import com.example.Code.Architect.dto.response.FileContentDTO;
import com.example.Code.Architect.entity.GeneratedFile;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.exception.ResourceNotFoundException;
import com.example.Code.Architect.repository.GeneratedFileRepository;
import com.example.Code.Architect.repository.ProjectRepository;
import com.example.Code.Architect.security.CurrentUserProvider;
import com.example.Code.Architect.service.NotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WorkspaceFileServiceImplTest {

    @Mock private ProjectRepository projectRepository;
    @Mock private GeneratedFileRepository generatedFileRepository;
    @Mock private CurrentUserProvider currentUserProvider;
    @Mock private NotificationService notificationService;
    @Mock private com.example.Code.Architect.repository.FileVersionRepository fileVersionRepository;

    private WorkspaceFileServiceImpl workspaceFileService;
    private Project ownedProject;

    @BeforeEach
    void setUp() {
        workspaceFileService = new WorkspaceFileServiceImpl(
                projectRepository,
                generatedFileRepository,
                currentUserProvider,
                notificationService,
                fileVersionRepository
        );

        ownedProject = new Project(1L, "EcoCart", "Store");
        ownedProject.setId(1L);
    }

    @Test
    void testCreateFileInfersExtensionAndNormalizesPath() {
        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);
        when(projectRepository.findWritableById(1L, 1L))
                .thenReturn(Optional.of(ownedProject));

        when(generatedFileRepository.findByProjectIdAndFilePath(
                1L, "src/App.jsx"
        )).thenReturn(Optional.empty());

        when(generatedFileRepository.save(any(GeneratedFile.class)))
                .thenAnswer(inv -> {
                    GeneratedFile f = inv.getArgument(0);
                    f.setId(20L);
                    return f;
                });

        FileCreateRequestDTO req = new FileCreateRequestDTO();
        req.setFilePath("src\\App.jsx");
        req.setContent("export default function App() {}");

        FileContentDTO created = workspaceFileService.createFile(1L, req);

        assertEquals("src/App.jsx", created.getFilePath());
        assertEquals("jsx", created.getFileType());
    }

    @Test
    void testCreateFileRejectsTraversalPath() {
        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);
        when(projectRepository.findWritableById(1L, 1L))
                .thenReturn(Optional.of(ownedProject));

        FileCreateRequestDTO req = new FileCreateRequestDTO();
        req.setFilePath("../secret.env");

        assertThrows(
                IllegalArgumentException.class,
                () -> workspaceFileService.createFile(1L, req)
        );

        verify(generatedFileRepository, never()).save(any());
    }

    @Test
    void testUpdateFileUpdatesContent() {
        GeneratedFile file = new GeneratedFile(
                1L,
                "README.md",
                "md",
                "# Old"
        );

        file.setId(5L);

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);
        when(projectRepository.findWritableById(1L, 1L))
                .thenReturn(Optional.of(ownedProject));
        when(generatedFileRepository.findById(5L))
                .thenReturn(Optional.of(file));
        when(generatedFileRepository.save(any(GeneratedFile.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        FileContentDTO updated = workspaceFileService.updateFileContent(
                1L,
                5L,
                new FileUpdateRequestDTO("# New")
        );

        assertEquals("# New", updated.getContent());
    }

    @Test
    void testDeleteFileRejectsMismatchedProjectId() {
        GeneratedFile otherProjectFile = new GeneratedFile(
                99L,
                "README.md",
                "md",
                "# Other"
        );

        otherProjectFile.setId(5L);

        when(currentUserProvider.getCurrentUserId()).thenReturn(1L);
        when(projectRepository.findWritableById(1L, 1L))
                .thenReturn(Optional.of(ownedProject));
        when(generatedFileRepository.findById(5L))
                .thenReturn(Optional.of(otherProjectFile));

        assertThrows(
                ResourceNotFoundException.class,
                () -> workspaceFileService.deleteFile(1L, 5L)
        );

        verify(generatedFileRepository, never()).delete(any());
    }
}
