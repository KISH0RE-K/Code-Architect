
export const PROJECT_STATUS = Object.freeze({
    PENDING: "PENDING",
    GENERATED: "GENERATED",
    PUSHED: "PUSHED",
    DEPLOYED: "DEPLOYED",
    FAILED: "FAILED",
});

export const GITHUB_STATUS = Object.freeze({
    NOT_CONNECTED: "NOT_CONNECTED",
    CONNECTED: "CONNECTED",
    PUSHING: "PUSHING",
    PUSHED: "PUSHED",
    FAILED: "FAILED",
});

export const VERCEL_STATUS = Object.freeze({
    NOT_DEPLOYED: "NOT_DEPLOYED",
    DEPLOYING: "DEPLOYING",
    DEPLOYED: "DEPLOYED",
    FAILED: "FAILED",
});

export function normalizeProjectStatus(status) {

    const value = String(status || "PENDING")
        .trim()
        .toUpperCase()
        .replace(/[ -]+/g, "_");

    const legacyStatuses = {
        CREATED: "PENDING",
        GENERATING: "PENDING",
        IN_PROGRESS: "PENDING",
        PROCESSING: "PENDING",
        PUSHING: "PENDING",
        DEPLOYING: "PENDING",

        READY: "GENERATED",
        COMPLETED: "GENERATED",
        COMPLETE: "GENERATED",
        SUCCESS: "GENERATED",
        SUCCESSFUL: "GENERATED",

        ERROR: "FAILED",
    };

    return legacyStatuses[value] ||
        (
            Object.values(PROJECT_STATUS).includes(value)
                ? value
                : PROJECT_STATUS.PENDING
        );
}

export function getProjectStatusGroup(status) {
    return normalizeProjectStatus(status).toLowerCase();
}

export function getProjectStatusLabel(status) {
    const value = normalizeProjectStatus(status);

    return value.charAt(0) + value.slice(1).toLowerCase();
}

export function getProjectStatusColor(status) {

    const colors = {
        pending: "blue",
        generated: "green",
        pushed: "purple",
        deployed: "green",
        failed: "red",
    };

    return colors[getProjectStatusGroup(status)];
}

export function isProjectGenerated(status) {
    return [
        PROJECT_STATUS.GENERATED,
        PROJECT_STATUS.PUSHED,
        PROJECT_STATUS.DEPLOYED,
    ].includes(normalizeProjectStatus(status));
}

export function isProjectFailed(status) {
    return normalizeProjectStatus(status) ===
        PROJECT_STATUS.FAILED;
}
