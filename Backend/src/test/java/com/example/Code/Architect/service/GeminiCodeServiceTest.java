package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.response.GeneratedFileDTO;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.entity.ProjectConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {
    "codearchitect.gemini.mock-enabled=true"
})
class GeminiCodeServiceTest {

    @Autowired
    private GeminiCodeService geminiCodeService;

    @Test
    void testCodeGenerationReturnsValidFiles() {
        Project project = new Project(1L, "EcoCart", "Full-stack grocery store");
        ProjectConfig config = new ProjectConfig(1L, "FULLSTACK", "MONOLITHIC", "Spring Boot 3.2", "React 18", "MySQL");

        List<GeneratedFileDTO> files = geminiCodeService.generateCode(project, config);

        assertNotNull(files, "Generated files list should not be null");
        assertFalse(files.isEmpty(), "Generated files list should not be empty");

        System.out.println("Generated " + files.size() + " files:");
        for (GeneratedFileDTO file : files) {
            assertNotNull(file.getFilePath(), "File path must not be null");
            assertNotNull(file.getFileType(), "File type must not be null");
            assertNotNull(file.getFileContent(), "File content must not be null");
            assertFalse(file.getFileContent().isBlank(), "File content must not be blank");

            System.out.println("  -> [" + file.getFileType() + "] " + file.getFilePath());
        }

        // Verify key project files are included
        boolean hasReadme = files.stream().anyMatch(f -> f.getFilePath().equals("README.md"));
        boolean hasBackend = files.stream().anyMatch(f -> f.getFilePath().contains("backend"));
        boolean hasFrontend = files.stream().anyMatch(f -> f.getFilePath().contains("frontend"));

        assertTrue(hasReadme, "Must include README.md");
        assertTrue(hasBackend, "Must include backend files");
        assertTrue(hasFrontend, "Must include frontend files");
    }
}