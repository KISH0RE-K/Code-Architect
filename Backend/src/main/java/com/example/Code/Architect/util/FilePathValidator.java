package com.example.Code.Architect.util;

public class FilePathValidator {

    public static String validateAndNormalize(String rawPath) {
        if (rawPath == null || rawPath.isBlank()) {
            throw new IllegalArgumentException("File path cannot be empty");
        }

        String normalized = rawPath.trim().replace("\\", "/");

        if (normalized.startsWith("/") || normalized.contains(":")) {
            throw new IllegalArgumentException("Absolute file paths are not allowed: " + rawPath);
        }

        for (String part : normalized.split("/", -1)) {
            if (part.isBlank() || part.equals(".") || part.equals("..")) {
                throw new IllegalArgumentException("Invalid file path: " + rawPath);
            }
        }

        return normalized;
    }
}