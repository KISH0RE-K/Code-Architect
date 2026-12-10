package com.example.Code.Architect.util;

import com.example.Code.Architect.dto.response.GeneratedFileDTO;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.javaparser.JavaParser;
import com.github.javaparser.ParseResult;
import com.github.javaparser.ParserConfiguration;
import com.github.javaparser.Problem;
import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.ImportDeclaration;
import com.github.javaparser.ast.body.TypeDeclaration;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class GeneratedCodeValidator {

    private static final Pattern JS_IMPORT_PATTERN = Pattern.compile(
            "(?:import\\s+(?:[^'\"\\n;]*?\\s+from\\s+)?|import\\s*\\(\\s*)['\"]([^'\"\\n]+)['\"]");
    private static final Pattern API_RESOURCE_PATTERN = Pattern.compile(
            "/api/v1/([a-zA-Z0-9_-]+)");
    private static final Set<String> LEGACY_JAVAX_PREFIXES = Set.of(
            "javax.persistence", "javax.validation", "javax.servlet", "javax.annotation");

    public record ValidationIssue(String filePath, String message) {}

    private GeneratedCodeValidator() {}

    public static List<ValidationIssue> validate(
            List<GeneratedFileDTO> files,
            ObjectMapper objectMapper) {

        List<ValidationIssue> issues = new ArrayList<>();
        if (files == null || files.isEmpty()) {
            issues.add(new ValidationIssue("project", "No generated files to validate."));
            return issues;
        }

        JavaParser javaParser = new JavaParser(
                new ParserConfiguration().setLanguageLevel(ParserConfiguration.LanguageLevel.JAVA_17));

        Set<String> seenPaths = new HashSet<>();
        Map<String, CompilationUnit> parsedJava = new HashMap<>();
        Set<String> declaredJavaTypes = new HashSet<>();
        Set<String> backendResources = new HashSet<>();
        Set<String> declaredNpmDeps = new HashSet<>();
        boolean hasPackageJson = false;

        for (GeneratedFileDTO file : files) {
            if (file == null) {
                issues.add(new ValidationIssue("project", "Generated output contains a null file entry."));
                continue;
            }
            String safePath;
            try {
                safePath = FilePathValidator.validateAndNormalize(file.getFilePath());
            } catch (IllegalArgumentException ex) {
                issues.add(new ValidationIssue(String.valueOf(file.getFilePath()), ex.getMessage()));
                continue;
            }
            if (!seenPaths.add(safePath)) {
                issues.add(new ValidationIssue(safePath, "Duplicate file path: " + safePath));
                continue;
            }

            String content = file.getFileContent();
            if (content == null || content.isBlank()) {
                issues.add(new ValidationIssue(safePath, "File content is empty."));
                continue;
            }

            if (safePath.endsWith(".java")) {
                ParseResult<CompilationUnit> result = javaParser.parse(content);
                if (!result.isSuccessful() || result.getResult().isEmpty()) {
                    issues.add(new ValidationIssue(safePath,
                            "Java syntax error: " + formatProblems(result.getProblems())));
                    continue;
                }
                CompilationUnit cu = result.getResult().get();
                parsedJava.put(safePath, cu);
                checkJavaStructure(safePath, cu, declaredJavaTypes, issues);
                collectBackendResources(content, backendResources);
            } else if ("package.json".equals(safePath) || safePath.endsWith("/package.json")) {
                hasPackageJson = true;
                collectNpmDependencies(safePath, content, objectMapper, declaredNpmDeps, issues);
            }
        }

        // Second pass across files once all generated types and backend routes are known.
        for (Map.Entry<String, CompilationUnit> entry : parsedJava.entrySet()) {
            checkMissingInternalImports(entry.getKey(), entry.getValue(), declaredJavaTypes, issues);
        }

        for (GeneratedFileDTO file : files) {
            if (file == null || file.getFilePath() == null || file.getFileContent() == null) continue;
            String path = file.getFilePath();
            if (isJsFile(path)) {
                if (hasPackageJson) {
                    checkNpmImports(path, file.getFileContent(), declaredNpmDeps, issues);
                }
                if (!backendResources.isEmpty()) {
                    checkFrontendEndpoints(path, file.getFileContent(), backendResources, issues);
                }
            }
        }

        return issues;
    }

    private static void checkJavaStructure(
            String path,
            CompilationUnit cu,
            Set<String> declaredJavaTypes,
            List<ValidationIssue> issues) {

        String declaredPkg = cu.getPackageDeclaration()
                .map(p -> p.getNameAsString())
                .orElse("");
        String expectedPkg = expectedJavaPackage(path);
        if (expectedPkg != null && !expectedPkg.equals(declaredPkg)) {
            issues.add(new ValidationIssue(path,
                    "Package '" + declaredPkg + "' does not match folder path (expected '" + expectedPkg + "')."));
        }

        String fileName = path.contains("/") ? path.substring(path.lastIndexOf('/') + 1) : path;
        List<TypeDeclaration<?>> publicTypes = cu.getTypes().stream()
                .filter(TypeDeclaration::isPublic)
                .toList();
        if (publicTypes.size() > 1) {
            issues.add(new ValidationIssue(path, "Only one public class/interface is allowed per .java file."));
        } else if (publicTypes.size() == 1) {
            String expectedFile = publicTypes.get(0).getNameAsString() + ".java";
            if (!expectedFile.equals(fileName)) {
                issues.add(new ValidationIssue(path,
                        "Public type '" + publicTypes.get(0).getNameAsString()
                                + "' must be saved as '" + expectedFile + "'."));
            }
        }

        for (TypeDeclaration<?> type : cu.findAll(TypeDeclaration.class)) {
            type.getFullyQualifiedName().ifPresent(declaredJavaTypes::add);
        }

        for (ImportDeclaration imp : cu.getImports()) {
            String name = imp.getNameAsString();
            if (imp.isAsterisk()) {
                issues.add(new ValidationIssue(path,
                        "Wildcard import '" + name + ".*' is not allowed; write explicit imports."));
            }
            if (name.startsWith("lombok.")) {
                issues.add(new ValidationIssue(path,
                        "Lombok import '" + name + "' is not allowed (Lombok is not in pom.xml)."));
            }
            for (String legacy : LEGACY_JAVAX_PREFIXES) {
                if (name.startsWith(legacy + ".") || name.equals(legacy)) {
                    issues.add(new ValidationIssue(path,
                            "Legacy import '" + name + "' must use jakarta.* for Spring Boot 3."));
                }
            }
        }
    }

    private static void checkMissingInternalImports(
            String path,
            CompilationUnit cu,
            Set<String> declaredJavaTypes,
            List<ValidationIssue> issues) {

        for (ImportDeclaration imp : cu.getImports()) {
            if (imp.isAsterisk() || imp.isStatic()) continue;
            String name = imp.getNameAsString();
            if (name.startsWith(ProjectTemplateGenerator.BASE_PACKAGE + ".")
                    && !declaredJavaTypes.contains(name)) {
                issues.add(new ValidationIssue(path,
                        "Imports project class '" + name + "' which was not generated."));
            }
        }
    }

    private static void collectBackendResources(String javaContent, Set<String> backendResources) {
        if (!javaContent.contains("@RestController") && !javaContent.contains("Mapping")) {
            return;
        }
        Matcher m = API_RESOURCE_PATTERN.matcher(javaContent);
        while (m.find()) {
            backendResources.add(m.group(1).toLowerCase());
        }
    }

    private static void collectNpmDependencies(
            String path,
            String content,
            ObjectMapper objectMapper,
            Set<String> declaredDeps,
            List<ValidationIssue> issues) {
        try {
            JsonNode root = objectMapper.readTree(content);
            addKeys(root.path("dependencies"), declaredDeps);
            addKeys(root.path("devDependencies"), declaredDeps);
        } catch (Exception ex) {
            issues.add(new ValidationIssue(path, "Invalid package.json syntax: " + ex.getMessage()));
        }
    }

    private static void addKeys(JsonNode node, Set<String> out) {
        if (node != null && node.isObject()) {
            node.fieldNames().forEachRemaining(out::add);
        }
    }

    private static void checkNpmImports(
            String path,
            String content,
            Set<String> declaredDeps,
            List<ValidationIssue> issues) {
        Matcher m = JS_IMPORT_PATTERN.matcher(content);
        Set<String> checked = new LinkedHashSet<>();
        while (m.find()) {
            String spec = m.group(1).trim();
            if (spec.isEmpty() || spec.startsWith(".") || spec.startsWith("/")
                    || spec.startsWith("http:") || spec.startsWith("https:") || spec.startsWith("@/")) {
                continue;
            }
            String pkgName = extractPackageName(spec);
            if (checked.add(pkgName) && !declaredDeps.contains(pkgName)) {
                issues.add(new ValidationIssue(path,
                        "Imports npm package '" + pkgName + "' which is missing from package.json."));
            }
        }
    }

    private static void checkFrontendEndpoints(
            String path,
            String content,
            Set<String> backendResources,
            List<ValidationIssue> issues) {
        Matcher m = API_RESOURCE_PATTERN.matcher(content);
        Set<String> checked = new LinkedHashSet<>();
        while (m.find()) {
            String resource = m.group(1).toLowerCase();
            if (checked.add(resource) && !backendResources.contains(resource)) {
                issues.add(new ValidationIssue(path,
                        "Calls endpoint '/api/v1/" + resource + "' which has no matching backend controller."));
            }
        }
    }

    private static String extractPackageName(String spec) {
        String[] parts = spec.split("/");
        if (spec.startsWith("@") && parts.length >= 2) {
            return parts[0] + "/" + parts[1];
        }
        return parts[0];
    }

    private static String expectedJavaPackage(String path) {
        String marker = null;
        if (path.contains("src/main/java/")) {
            marker = "src/main/java/";
        } else if (path.contains("src/test/java/")) {
            marker = "src/test/java/";
        }
        if (marker == null) return null;

        int start = path.indexOf(marker) + marker.length();
        int lastSlash = path.lastIndexOf('/');
        if (lastSlash <= start) return "";
        return path.substring(start, lastSlash).replace('/', '.');
    }

    private static boolean isJsFile(String path) {
        return path.endsWith(".js") || path.endsWith(".jsx")
                || path.endsWith(".ts") || path.endsWith(".tsx");
    }

    private static String formatProblems(List<Problem> problems) {
        if (problems == null || problems.isEmpty()) return "Unknown syntax error.";
        StringBuilder sb = new StringBuilder();
        int limit = Math.min(problems.size(), 3);
        for (int i = 0; i < limit; i++) {
            if (i > 0) sb.append(" | ");
            sb.append(problems.get(i).getVerboseMessage());
        }
        return sb.toString();
    }
}