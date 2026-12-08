package com.example.Code.Architect.dto.response;

import com.example.Code.Architect.entity.GeneratedFile;

public class FileSummaryDTO {

    private Long id;
    private String name;
    private String path;
    private String type;

    public FileSummaryDTO() {}

    public static FileSummaryDTO fromEntity(GeneratedFile file) {
        FileSummaryDTO dto = new FileSummaryDTO();
        dto.id = file.getId();
        dto.path = file.getFilePath();
        dto.type = file.getFileType();
        int lastSlash = file.getFilePath().lastIndexOf('/');
        dto.name = (lastSlash >= 0) ? file.getFilePath().substring(lastSlash + 1) : file.getFilePath();
        return dto;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getPath() { return path; }
    public String getType() { return type; }
}