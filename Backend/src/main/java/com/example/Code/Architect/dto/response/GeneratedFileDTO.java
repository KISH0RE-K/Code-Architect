package com.example.Code.Architect.dto.response;

public class GeneratedFileDTO {
    private String filePath;
    private String fileContent;
    private String fileType;
    public GeneratedFileDTO() {}
    public GeneratedFileDTO(String filePath, String fileContent, String fileType) {
        this.filePath = filePath;
        this.fileContent = fileContent;
        this.fileType = fileType;
    }
    public String getFilePath() { return filePath; }
    public void setFilePath(String filePath) { this.filePath = filePath; }
    public String getFileContent() { return fileContent; }
    public void setFileContent(String fileContent) { this.fileContent = fileContent; }
    public String getFileType() { return fileType; }
    public void setFileType(String fileType) { this.fileType = fileType; }
}