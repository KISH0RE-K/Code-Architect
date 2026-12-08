
package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.response.DebugFixResponseDTO;
import com.example.Code.Architect.dto.response.GeneratedFileDTO;
import com.example.Code.Architect.dto.response.PromptAnalysisResponseDTO;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.entity.ProjectConfig;

import java.util.List;

public interface GeminiCodeService {

    PromptAnalysisResponseDTO analyzePrompt(String prompt);

    List<GeneratedFileDTO> generateCode(
            Project project,
            ProjectConfig config
    );

    default List<GeneratedFileDTO> generateCode(
            Project project,
            ProjectConfig config,
            GenerationProgressListener progressListener
    ) {
        return generateCode(project, config);
    }

    DebugFixResponseDTO generateFix(
            Project project,
            ProjectConfig config,
            Long testRunId,
            String filePath,
            String fileContent,
            String errorLog
    );

    /**
     * Sends a fully built assistant prompt to Gemini and returns the raw
     * JSON text of the answer ({"reply": ..., "edits": [...]}).
     */
    String generateAssistantJson(String prompt);

    @FunctionalInterface
    interface GenerationProgressListener {

        void onProgress(
                String stage,
                int generatedFiles,
                int totalFiles,
                String message
        );
    }
}
