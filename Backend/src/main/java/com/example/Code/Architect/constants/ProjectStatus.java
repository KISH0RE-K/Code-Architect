
package com.example.Code.Architect.constants;

public final class ProjectStatus {

    private ProjectStatus() {}

    // Main project lifecycle
    public static final String PENDING = "PENDING";
    public static final String GENERATED = "GENERATED";
    public static final String PUSHED = "PUSHED";
    public static final String DEPLOYED = "DEPLOYED";
    public static final String FAILED = "FAILED";

    // GitHub integration
    public static final String GITHUB_NOT_CONNECTED = "NOT_CONNECTED";
    public static final String GITHUB_CONNECTED = "CONNECTED";
    public static final String GITHUB_PUSHING = "PUSHING";
    public static final String GITHUB_PUSHED = "PUSHED";
    public static final String GITHUB_FAILED = "FAILED";

    // Vercel integration
    public static final String VERCEL_NOT_DEPLOYED = "NOT_DEPLOYED";
    public static final String VERCEL_DEPLOYING = "DEPLOYING";
    public static final String VERCEL_DEPLOYED = "DEPLOYED";
    public static final String VERCEL_FAILED = "FAILED";

    public static final String RENDER_NOT_DEPLOYED = "NOT_DEPLOYED";
    public static final String RENDER_DEPLOYING = "DEPLOYING";
    public static final String RENDER_DEPLOYED = "DEPLOYED";
    public static final String RENDER_FAILED = "FAILED";
}
