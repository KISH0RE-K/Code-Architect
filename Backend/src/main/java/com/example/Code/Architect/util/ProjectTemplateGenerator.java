package com.example.Code.Architect.util;

import com.example.Code.Architect.dto.response.GeneratedFileDTO;
import com.example.Code.Architect.entity.Project;
import com.example.Code.Architect.entity.ProjectConfig;

import java.util.LinkedHashMap;
import java.util.Map;

public final class ProjectTemplateGenerator {

    public static final String BASE_PACKAGE = "com.app.generated";

    private ProjectTemplateGenerator() {}

    public static Map<String, GeneratedFileDTO> generateBaseFiles(
            Project project,
            ProjectConfig config) {

        Map<String, GeneratedFileDTO> files = new LinkedHashMap<>();
        boolean fullStack = isFullStack(config);
        String backendRoot = fullStack ? "backend/" : "";
        String frontendRoot = fullStack ? "frontend/" : "";

        files.put(".gitignore", new GeneratedFileDTO(
                ".gitignore", rootGitignore(), "gitignore"));

        if (isSpringBoot(config)) {
            String baseJavaPath = backendRoot + "src/main/java/com/app/generated/";
            String resourcesPath = backendRoot + "src/main/resources/";

            files.put(backendRoot + "pom.xml", new GeneratedFileDTO(
                    backendRoot + "pom.xml", pomXml(), "xml"));
            files.put(backendRoot + "Dockerfile", new GeneratedFileDTO(
                    backendRoot + "Dockerfile", dockerfile(), "dockerfile"));
            files.put(backendRoot + ".dockerignore", new GeneratedFileDTO(
                    backendRoot + ".dockerignore", dockerignore(), "text"));
            files.put(resourcesPath + "application.properties", new GeneratedFileDTO(
                    resourcesPath + "application.properties", applicationProperties(), "properties"));
            files.put(baseJavaPath + "Application.java", new GeneratedFileDTO(
                    baseJavaPath + "Application.java", applicationClass(), "java"));
            files.put(baseJavaPath + "config/CorsConfig.java", new GeneratedFileDTO(
                    baseJavaPath + "config/CorsConfig.java", corsConfigClass(), "java"));
            files.put(baseJavaPath + "controller/HealthController.java", new GeneratedFileDTO(
                    baseJavaPath + "controller/HealthController.java", healthControllerClass(), "java"));
        }

        if (isReactVite(config)) {
            String appSlug = toSlug(project == null ? null : project.getName());
            String title = escapeHtml(project == null ? null : project.getName());

            files.put(frontendRoot + "package.json", new GeneratedFileDTO(
                    frontendRoot + "package.json", packageJson(appSlug), "json"));
            files.put(frontendRoot + "vite.config.js", new GeneratedFileDTO(
                    frontendRoot + "vite.config.js", viteConfigJs(), "js"));
            files.put(frontendRoot + "vercel.json", new GeneratedFileDTO(
                    frontendRoot + "vercel.json", vercelJson(), "json"));
            files.put(frontendRoot + "index.html", new GeneratedFileDTO(
                    frontendRoot + "index.html", indexHtml(title), "html"));
            files.put(frontendRoot + ".gitignore", new GeneratedFileDTO(
                    frontendRoot + ".gitignore", frontendGitignore(), "gitignore"));
        }

        return files;
    }

    public static boolean isSpringBoot(ProjectConfig config) {
        if (config == null) return true;
        String type = safeLower(config.getProjectType());
        if ("frontend".equals(type) || "mobile".equals(type)) return false;
        String backend = safeLower(config.getBackendFramework());
        return backend.isBlank() || "auto".equals(backend)
                || backend.contains("spring") || backend.contains("java");
    }

    public static boolean isReactVite(ProjectConfig config) {
        if (config == null) return true;
        String type = safeLower(config.getProjectType());
        if ("backend".equals(type) || "mobile".equals(type)) return false;
        String frontend = safeLower(config.getFrontendFramework());
        return frontend.isBlank() || "auto".equals(frontend)
                || frontend.contains("react");
    }

    private static boolean isFullStack(ProjectConfig config) {
        if (config == null || config.getProjectType() == null || config.getProjectType().isBlank()) {
            return true;
        }
        String type = safeLower(config.getProjectType());
        return "fullstack".equals(type) || "auto".equals(type);
    }

    private static String pomXml() {
        return """
                <?xml version="1.0" encoding="UTF-8"?>
                <project xmlns="http://maven.apache.org/POM/4.0.0"
                         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
                         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
                    <modelVersion>4.0.0</modelVersion>
                    <parent>
                        <groupId>org.springframework.boot</groupId>
                        <artifactId>spring-boot-starter-parent</artifactId>
                        <version>3.4.3</version>
                        <relativePath/>
                    </parent>

                    <groupId>com.app</groupId>
                    <artifactId>generated-app</artifactId>
                    <version>1.0.0</version>

                    <properties>
                        <java.version>17</java.version>
                        <maven.compiler.release>17</maven.compiler.release>
                        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
                    </properties>

                    <dependencies>
                        <dependency>
                            <groupId>org.springframework.boot</groupId>
                            <artifactId>spring-boot-starter-web</artifactId>
                        </dependency>
                        <dependency>
                            <groupId>org.springframework.boot</groupId>
                            <artifactId>spring-boot-starter-data-jpa</artifactId>
                        </dependency>
                        <dependency>
                            <groupId>org.springframework.boot</groupId>
                            <artifactId>spring-boot-starter-validation</artifactId>
                        </dependency>
                        <dependency>
                            <groupId>org.springframework.boot</groupId>
                            <artifactId>spring-boot-starter-actuator</artifactId>
                        </dependency>
                        <dependency>
                            <groupId>com.mysql</groupId>
                            <artifactId>mysql-connector-j</artifactId>
                            <scope>runtime</scope>
                        </dependency>
                        <dependency>
                            <groupId>org.springframework.boot</groupId>
                            <artifactId>spring-boot-starter-test</artifactId>
                            <scope>test</scope>
                        </dependency>
                    </dependencies>

                    <build>
                        <plugins>
                            <plugin>
                                <groupId>org.springframework.boot</groupId>
                                <artifactId>spring-boot-maven-plugin</artifactId>
                            </plugin>
                        </plugins>
                    </build>
                </project>
                """;
    }

    private static String dockerfile() {
        return """
                FROM maven:3.9-eclipse-temurin-17 AS build
                WORKDIR /app
                COPY pom.xml .
                RUN mvn -B -ntp dependency:go-offline || true
                COPY src ./src
                RUN mvn -B -ntp clean package -DskipTests

                FROM eclipse-temurin:17-jre
                WORKDIR /app
                RUN groupadd -r appgroup && useradd -r -g appgroup appuser
                COPY --from=build --chown=appuser:appgroup /app/target/*.jar app.jar
                USER appuser
                ENV PORT=8080
                EXPOSE 8080
                ENTRYPOINT ["sh", "-c", "exec java -XX:+UseSerialGC -XX:MaxRAMPercentage=45.0 -XX:MaxMetaspaceSize=128m -XX:ReservedCodeCacheSize=64m -XX:+ExitOnOutOfMemoryError -jar /app/app.jar --server.port=${PORT:-8080}"]
                """;
    }

    private static String dockerignore() {
        return """
                target/
                .git/
                .env
                *.iml
                .idea/
                """;
    }

    private static String applicationProperties() {
        return """
                server.port=${PORT:8080}

                spring.datasource.url=${DB_URL:jdbc:mysql://localhost:3306/app_db?useSSL=false&allowPublicKeyRetrieval=true&createDatabaseIfNotExist=true}
                spring.datasource.username=${DB_USERNAME:root}
                spring.datasource.password=${DB_PASSWORD:}
                spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver

                spring.jpa.hibernate.ddl-auto=update
                spring.jpa.open-in-view=false

                management.endpoints.web.exposure.include=health
                management.endpoint.health.show-details=never

                app.cors.allowed-origins=${FRONTEND_URL:http://localhost:5173}
                """;
    }

    private static String applicationClass() {
        return """
                package com.app.generated;

                import org.springframework.boot.SpringApplication;
                import org.springframework.boot.autoconfigure.SpringBootApplication;

                @SpringBootApplication
                public class Application {
                    public static void main(String[] args) {
                        SpringApplication.run(Application.class, args);
                    }
                }
                """;
    }

    private static String corsConfigClass() {
        return """
                package com.app.generated.config;

                import org.springframework.beans.factory.annotation.Value;
                import org.springframework.context.annotation.Configuration;
                import org.springframework.web.servlet.config.annotation.CorsRegistry;
                import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

                import java.util.ArrayList;
                import java.util.List;

                @Configuration
                public class CorsConfig implements WebMvcConfigurer {

                    @Value("${app.cors.allowed-origins:http://localhost:5173}")
                    private String allowedOrigins;

                    @Override
                    public void addCorsMappings(CorsRegistry registry) {
                        List<String> origins = new ArrayList<>();
                        origins.add("http://localhost:*");
                        origins.add("https://*.vercel.app");
                        if (allowedOrigins != null && !allowedOrigins.isBlank()) {
                            for (String item : allowedOrigins.split(",")) {
                                String cleaned = item.trim().replaceAll("/+$", "");
                                if (!cleaned.isEmpty() && !origins.contains(cleaned)) {
                                    origins.add(cleaned);
                                }
                            }
                        }
                        registry.addMapping("/**")
                                .allowedOriginPatterns(origins.toArray(new String[0]))
                                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                                .allowedHeaders("*")
                                .allowCredentials(true);
                    }
                }
                """;
    }

    private static String healthControllerClass() {
        return """
                package com.app.generated.controller;

                import org.springframework.web.bind.annotation.GetMapping;
                import org.springframework.web.bind.annotation.RequestMapping;
                import org.springframework.web.bind.annotation.RestController;

                import java.util.Map;

                @RestController
                @RequestMapping("/api/v1/health")
                public class HealthController {

                    @GetMapping
                    public Map<String, String> health() {
                        return Map.of("status", "UP");
                    }
                }
                """;
    }

    private static String packageJson(String appSlug) {
        return """
                {
                  "name": "%s",
                  "private": true,
                  "version": "1.0.0",
                  "type": "module",
                  "scripts": {
                    "dev": "vite",
                    "build": "vite build",
                    "preview": "vite preview"
                  },
                  "dependencies": {
                    "axios": "^1.7.9",
                    "lucide-react": "^0.468.0",
                    "react": "^18.3.1",
                    "react-dom": "^18.3.1",
                    "react-router-dom": "^6.28.0"
                  },
                  "devDependencies": {
                    "@vitejs/plugin-react": "^4.3.4",
                    "vite": "^5.4.11"
                  }
                }
                """.formatted(appSlug);
    }

    private static String viteConfigJs() {
        return """
                import { defineConfig } from "vite";
                import react from "@vitejs/plugin-react";

                export default defineConfig({
                  plugins: [react()],
                  build: {
                    outDir: "dist"
                  }
                });
                """;
    }

    private static String vercelJson() {
        return """
                {
                  "rewrites": [
                    { "source": "/(.*)", "destination": "/index.html" }
                  ]
                }
                """;
    }

    private static String indexHtml(String title) {
        return """
                <!doctype html>
                <html lang="en">
                  <head>
                    <meta charset="UTF-8" />
                    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                    <title>%s</title>
                  </head>
                  <body>
                    <div id="root"></div>
                    <script type="module" src="/src/main.jsx"></script>
                  </body>
                </html>
                """.formatted(title);
    }

    private static String rootGitignore() {
        return """
                target/
                node_modules/
                dist/
                .env
                .env.local
                *.iml
                .idea/
                .DS_Store
                """;
    }

    private static String frontendGitignore() {
        return """
                node_modules/
                dist/
                .env
                .env.local
                """;
    }

    private static String safeLower(String value) {
        return value == null ? "" : value.trim().toLowerCase();
    }

    private static String toSlug(String name) {
        if (name == null || name.isBlank()) return "generated-frontend";
        String slug = name.toLowerCase().replaceAll("[^a-z0-9-]+", "-").replaceAll("^-|-$", "");
        return slug.isBlank() ? "generated-frontend" : slug;
    }

    private static String escapeHtml(String value) {
        if (value == null || value.isBlank()) return "Code Architect App";
        return value.trim()
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;");
    }
}