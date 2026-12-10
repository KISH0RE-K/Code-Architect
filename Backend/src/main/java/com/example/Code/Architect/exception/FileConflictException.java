package com.example.Code.Architect.exception;

public class FileConflictException extends RuntimeException {

    private final Long fileId;
    private final String filePath;
    private final String currentContent;
    private final String currentVersion;
    private final String editorName;
    private final String changedAt;

    public FileConflictException(Long fileId, String filePath, String currentContent,
                                 String currentVersion, String editorName, String changedAt) {
        super("This file was changed by someone else while you were editing.");
        this.fileId = fileId;
        this.filePath = filePath;
        this.currentContent = currentContent;
        this.currentVersion = currentVersion;
        this.editorName = editorName;
        this.changedAt = changedAt;
    }

    public Long getFileId() { return fileId; }
    public String getFilePath() { return filePath; }
    public String getCurrentContent() { return currentContent; }
    public String getCurrentVersion() { return currentVersion; }
    public String getEditorName() { return editorName; }
    public String getChangedAt() { return changedAt; }
}