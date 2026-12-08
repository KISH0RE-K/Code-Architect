package com.example.Code.Architect.util;

import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.entity.ProjectConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class PromptBuilderTest {

    private Project sampleProject;
    private ProjectConfig sampleConfig;

    @BeforeEach
    void setUp() {
        sampleProject = new Project(1L, "EcoCart", "A full-stack grocery ordering store");
        sampleConfig = new ProjectConfig(1L, "FULLSTACK", "MONOLITHIC", "Spring Boot 3.2", "React 18", "MySQL");
    }

    @Test
    void testNoUnresolvedPlaceholdersRemain() {
        String prompt = PromptBuilder.buildCodeGenerationPrompt(sampleProject, sampleConfig);

        assertFalse(prompt.contains("{{"));
        assertFalse(prompt.contains("}}"));
        assertTrue(prompt.contains("EcoCart"));
        assertTrue(prompt.contains("MySQL"));
    }

    @Test
    void testSpecialCharactersAreSafe() {
        Project specialProject = new Project(1L, "100% Deals & \"Offers\" {Test}",
                "Supports %s, %d, 'single', \"double\", and {braces}");
        ProjectConfig config = new ProjectConfig(1L, "AUTO", "AUTO", "Node.js 100%", "React", "MySQL");

        String prompt = assertDoesNotThrow(() -> PromptBuilder.buildCodeGenerationPrompt(specialProject, config));
        assertTrue(prompt.contains("100% Deals & \"Offers\" {Test}"));
        assertTrue(prompt.contains("%s, %d"));
    }

    @Test
    void testNullConfigValuesBecomeAuto() {
        Project project = new Project(1L, "QuickTask", "Simple task manager");
        ProjectConfig nullConfig = new ProjectConfig();

        String prompt = PromptBuilder.buildCodeGenerationPrompt(project, nullConfig);

        assertTrue(prompt.contains("Frontend Framework: AUTO"));
        assertTrue(prompt.contains("Backend Framework: AUTO"));
        assertTrue(prompt.contains("Database: AUTO"));
        assertFalse(prompt.contains("null"));
    }

    @Test
    void testAllBuildersReturnNonEmptyTextWithoutPlaceholders() {
        List<String> prompts = List.of(
                PromptBuilder.buildCodeGenerationPrompt(sampleProject, sampleConfig),
                PromptBuilder.buildPlanningPrompt(sampleProject, sampleConfig),
                PromptBuilder.buildFileGenerationPrompt(sampleProject, sampleConfig, "{}", List.of("README.md")),
                PromptBuilder.buildRepairPrompt("{bad json", "Unexpected character"),
                PromptBuilder.buildFixPrompt(sampleProject, sampleConfig, "App.java", "code", "NullPointerException")
        );

        for (String p : prompts) {
            assertFalse(p.isBlank());
            assertFalse(p.contains("{{"));
            assertFalse(p.contains("}}"));
        }
    }
}