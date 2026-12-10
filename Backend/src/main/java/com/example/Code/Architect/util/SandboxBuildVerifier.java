package com.example.Code.Architect.util;

import com.example.Code.Architect.dto.response.GeneratedFileDTO;
import com.example.Code.Architect.util.GeneratedCodeValidator.ValidationIssue;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

public final class SandboxBuildVerifier {

    private static final Logger log = LoggerFactory.getLogger(SandboxBuildVerifier.class);
    private static final Pattern MAVEN_JAVA_ERROR = Pattern.compile(
            "\\[ERROR]\\s+[^\\n]*?(src/(?:main|test)/java/[^:\\]\\s]+\\.java):\\[(\\d+,\\d+)]\\s*(.+)");

    private SandboxBuildVerifier() {}

    public static List<ValidationIssue> verify(List<GeneratedFileDTO> files) {
        List<ValidationIssue> issues = new ArrayList<>();
        if (files == null || files.isEmpty()) return issues;

        Path tempRoot = null;
        try {
            tempRoot = Files.createTempDirectory("ca-verify-");
            for (GeneratedFileDTO file : files) {
                if (file == null || file.getFilePath() == null || file.getFileContent() == null) continue;
                String safePath = FilePathValidator.validateAndNormalize(file.getFilePath());
                Path target = tempRoot.resolve(safePath).normalize();
                if (!target.startsWith(tempRoot)) {
                    throw new IllegalArgumentException("Unsafe path: " + safePath);
                }
                Files.createDirectories(target.getParent());
                Files.writeString(target, file.getFileContent(), StandardCharsets.UTF_8);
            }

            Path backendDir = findDirWithFile(tempRoot, "pom.xml", List.of("backend", ""));
            if (backendDir != null) {
                verifyMaven(tempRoot, backendDir, issues);
            }

            Path frontendDir = findDirWithFile(tempRoot, "package.json", List.of("frontend", ""));
            if (frontendDir != null) {
                verifyVite(tempRoot, frontendDir, issues);
            }
        } catch (IOException ex) {
            log.warn("Sandbox build verification could not prepare temp files: {}", ex.getMessage());
        } finally {
            deleteQuietly(tempRoot);
        }
        return issues;
    }

    private static void verifyMaven(Path root, Path backendDir, List<ValidationIssue> issues) {
        String mvn = isWindows() ? "mvn.cmd" : "mvn";
        CommandResult result = runCommand(backendDir, 120, mvn, "-B", "-q", "compile");
        if (result.toolMissing || result.exitCode == 0) return;

        String prefix = root.equals(backendDir) ? "" : root.relativize(backendDir).toString().replace("\\", "/") + "/";
        Matcher m = MAVEN_JAVA_ERROR.matcher(result.output);
        while (m.find()) {
            issues.add(new ValidationIssue(
                    prefix + m.group(1),
                    "Compile error [" + m.group(2) + "]: " + m.group(3).trim()));
        }
        if (issues.isEmpty()) {
            issues.add(new ValidationIssue(prefix + "pom.xml", tail(result.output, 800)));
        }
    }

    private static void verifyVite(Path root, Path frontendDir, List<ValidationIssue> issues) {
        String npm = isWindows() ? "npm.cmd" : "npm";
        String prefix = root.equals(frontendDir) ? "" : root.relativize(frontendDir).toString().replace("\\", "/") + "/";

        CommandResult install = runCommand(
                frontendDir, 120, npm, "install", "--ignore-scripts", "--no-audit", "--no-fund");
        if (install.toolMissing) return;
        if (install.exitCode != 0) {
            issues.add(new ValidationIssue(prefix + "package.json", "npm install failed: " + tail(install.output, 800)));
            return;
        }

        CommandResult build = runCommand(frontendDir, 90, npm, "run", "build");
        if (!build.toolMissing && build.exitCode != 0) {
            issues.add(new ValidationIssue(prefix + "src/App.jsx", "Vite build failed: " + tail(build.output, 800)));
        }
    }

    private static CommandResult runCommand(Path workDir, int timeoutSeconds, String... command) {
        Path logFile = null;
        try {
            logFile = Files.createTempFile("ca-build-", ".log");
            ProcessBuilder pb = new ProcessBuilder(command);
            pb.directory(workDir.toFile());
            pb.redirectErrorStream(true);
            pb.redirectOutput(logFile.toFile());

            Process process = pb.start();
            boolean finished = process.waitFor(timeoutSeconds, TimeUnit.SECONDS);
            if (!finished) {
                process.destroyForcibly();
                return new CommandResult(1, false, "Build check timed out after " + timeoutSeconds + "s.");
            }
            String out = Files.readString(logFile, StandardCharsets.UTF_8);
            return new CommandResult(process.exitValue(), false, out);
        } catch (IOException ex) {
            log.warn("Build tool unavailable ({}): {}", command[0], ex.getMessage());
            return new CommandResult(0, true, "");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return new CommandResult(1, false, "Build check interrupted.");
        } finally {
            if (logFile != null) {
                try { Files.deleteIfExists(logFile); } catch (IOException ignored) {}
            }
        }
    }

    private static Path findDirWithFile(Path root, String fileName, List<String> candidates) {
        for (String sub : candidates) {
            Path dir = sub.isEmpty() ? root : root.resolve(sub);
            if (Files.isRegularFile(dir.resolve(fileName))) return dir;
        }
        return null;
    }

    private static boolean isWindows() {
        return System.getProperty("os.name", "").toLowerCase().contains("win");
    }

    private static String tail(String text, int maxChars) {
        if (text == null || text.isBlank()) return "Unknown build error.";
        String trimmed = text.trim();
        return trimmed.length() > maxChars ? trimmed.substring(trimmed.length() - maxChars) : trimmed;
    }

    private static void deleteQuietly(Path dir) {
        if (dir == null || !Files.exists(dir)) return;
        try (Stream<Path> walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                try { Files.deleteIfExists(p); } catch (IOException ignored) {}
            });
        } catch (IOException ignored) {}
    }

    private record CommandResult(int exitCode, boolean toolMissing, String output) {}
}