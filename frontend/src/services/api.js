
import axios from "axios";

export const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL ||
    "http://localhost:1234/api",
  timeout: 120000
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("ca_token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// AI limit errors the user can fix by supplying a value (key / token budget).
export const AI_LIMIT_CODES = [
  "ERR_AI_QUOTA",
  "ERR_AI_KEY",
  "ERR_AI_TOKEN_LIMIT"
];

// Set by AppProvider
let aiLimitHandler = null;

export const setAiLimitHandler = handler => {
  aiLimitHandler = handler;
};

// Handle unauthorized responses
api.interceptors.response.use(
  response => response,

  error => {
    const code = error.response?.data?.errorCode;

    if (
      aiLimitHandler &&
      AI_LIMIT_CODES.includes(code) &&
      error.config
    ) {
      return aiLimitHandler(
        code,
        error.response.data.message
      )
        .then(() => api(error.config))
        .catch(skipReason =>
          Promise.reject(
            skipReason === "skipped" ? error : skipReason
          )
        );
    }

    const isAuthCall =
      error.config?.url?.startsWith("/auth/");

    if (
      error.response?.status === 401 &&
      !isAuthCall
    ) {
      localStorage.removeItem("ca_token");
      localStorage.removeItem("ca_user");

      if (!window.location.pathname.startsWith("/login")) {
        window.location.assign("/login");
      }
    }

    return Promise.reject(error);
  }
);

const data = response => response.data;


// ==========================================
// AUTHENTICATION APIs
// ==========================================

export const authApi = {
  login: value =>
    api.post("/auth/login", value).then(data),

  register: value =>
    api.post("/auth/register", value).then(data),

  verifyEmail: token =>
    api.post("/auth/verify-email", { token }).then(data),

  resendVerification: email =>
    api.post("/auth/resend-verification", { email }).then(data),

  forgotPassword: email =>
    api.post("/auth/forgot-password", { email }).then(data),

  resetPassword: (token, newPassword) =>
    api.post("/auth/reset-password", {
      token,
      newPassword
    }).then(data),

  loginTwoFactor: (challengeToken, code) =>
    api.post("/auth/login/2fa", {
      challengeToken,
      code
    }).then(data),

  oauthProviders: () =>
    api.get("/auth/oauth/providers").then(data),

  // Full-page navigation target
  oauthStartUrl: provider =>
    `${api.defaults.baseURL}/auth/oauth/${provider}/start`
};


// ==========================================
// HELP CENTER AI ASSISTANT
// ==========================================

export const helpApi = {
  chat: value =>
    api.post(
      "/v1/help/assistant",
      value,
      { timeout: 120000 }
    ).then(data)
};


// ==========================================
// PROJECT APIs
// ==========================================

export const projectApi = {
  list: () =>
    api.get("/v1/projects").then(data),

  get: id =>
    api.get(`/v1/projects/${id}`).then(data),

  create: value =>
    api.post("/v1/projects", value).then(data),

  checkName: (name, excludeId) =>
    api.get("/v1/projects/name-available", {
      params: excludeId ? { name, excludeId } : { name }
    }).then(data),

  analyzePrompt: value =>
    api.post("/v1/projects/analyze-prompt", value).then(data),

  update: (id, value) =>
    api.put(`/v1/projects/${id}`, value).then(data),

  // Duplicate an existing project
  duplicate: id =>
    api.post(`/v1/projects/${id}/duplicate`).then(data),

  remove: id =>
    api.delete(`/v1/projects/${id}`).then(data),

    trash: () =>
    api.get("/v1/projects/trash").then(data),

  restore: id =>
    api.post(`/v1/projects/${id}/restore`).then(data),

  removePermanently: id =>
    api.delete(`/v1/projects/${id}/permanent`).then(data),

    invitations: () =>
    api.get("/v1/invitations").then(data),

     transferOwnership: (id, userId) =>
    api.post(`/v1/projects/${id}/members/transfer`, { userId }).then(data),

  requestEditAccess: id =>
    api.post(`/v1/projects/${id}/members/request-edit`).then(data),

  acceptInvitation: id =>
    api.post(`/v1/projects/${id}/members/accept`).then(data),

  declineInvitation: id =>
    api.post(`/v1/projects/${id}/members/decline`).then(data),

    pin: id =>
    api.put(`/v1/projects/${id}/pin`).then(data),

  unpin: id =>
    api.delete(`/v1/projects/${id}/pin`).then(data),

    latestTests: id =>
    api.get(`/v1/projects/${id}/tests/latest`).then(data),

  runTests: id =>
    api.post(`/v1/projects/${id}/test`, {}, { timeout: 600000 }).then(data),

  saveConfig: (id, value) =>
    api.post(`/v1/projects/${id}/config`, value).then(data),

  getConfig: id =>
    api.get(`/v1/projects/${id}/config`).then(data),

  getProjectLogs: projectId =>
  api.get(`/v1/projects/${projectId}/logs`).then(data),
  // Code generation
  generate: id =>
    api.post(
      `/v1/projects/${id}/generate`,
      {},
      { timeout: 900000 }
    ).then(data),

  generationProgress: id =>
    api.get(`/v1/projects/${id}/generation-progress`).then(data),

  listFiles: id =>
    api.get(`/v1/projects/${id}/files`).then(data),

  getFile: (id, fileId) =>
    api.get(`/v1/projects/${id}/files/${fileId}`).then(data),

  saveFile: (id, fileId, value) =>
    api.put(
      `/v1/projects/${id}/files/${fileId}`,
      value
    ).then(data),

  createFile: (id, value) =>
    api.post(`/v1/projects/${id}/files`, value).then(data),

  deleteFile: (id, fileId) =>
    api.delete(
      `/v1/projects/${id}/files/${fileId}`
    ).then(data),

  fileVersions: (id, fileId) =>
    api.get(
      `/v1/projects/${id}/files/${fileId}/versions`
    ).then(data),

  fileVersion: (id, fileId, versionId) =>
    api.get(
      `/v1/projects/${id}/files/${fileId}/versions/${versionId}`
    ).then(data),

    restoreFileVersion: (id, fileId, versionId, expectedVersion) =>
    api.post(
      `/v1/projects/${id}/files/${fileId}/versions/${versionId}/restore`,
      null,
      { params: expectedVersion ? { expectedVersion } : {} }
    ).then(data),

  importGitHub: value =>
    api.post(
      "/v1/projects/import/github",
      value,
      { timeout: 300000 }
    ).then(data),

  members: id =>
    api.get(`/v1/projects/${id}/members`).then(data),

  inviteMember: (id, value) =>
    api.post(
      `/v1/projects/${id}/members`,
      value
    ).then(data),

  changeMemberRole: (id, userId, role) =>
    api.put(
      `/v1/projects/${id}/members/${userId}`,
      { role }
    ).then(data),

  removeMember: (id, userId) =>
    api.delete(
      `/v1/projects/${id}/members/${userId}`
    ).then(data),

  debugFix: (id, value) =>
    api.post(
      `/v1/projects/${id}/debug/fix`,
      value
    ).then(data),

  // Workspace AI assistant
  assistantChat: (id, value) =>
    api.post(
      `/v1/projects/${id}/assistant/chat`,
      value,
      { timeout: 100000 }
    ).then(data),

  assistantHistory: id =>
    api.get(
      `/v1/projects/${id}/assistant/history`
    ).then(data),

  clearAssistantHistory: id =>
    api.delete(
      `/v1/projects/${id}/assistant/history`
    ).then(data),

  downloadZip: id =>
    api.get(
      `/v1/projects/${id}/download`,
      { responseType: "blob" }
    )
};


// ==========================================
// GITHUB AND VERCEL INTEGRATION APIs
// ==========================================

export const integrationApi = {
  githubPush: (projectId, value = {}) =>
    api.post(
      `/v1/projects/${projectId}/github/push`,
      value
    ).then(data),

  deploy: (projectId, value) =>
    api.post(
      `/v1/projects/${projectId}/vercel/deploy`,
      value
    ).then(data),

  deploymentStatus: (projectId, value) =>
    api.post(
      `/v1/projects/${projectId}/vercel/status`,
      value
    ).then(data),

  githubCommits: projectId =>
    api.get(
      `/v1/projects/${projectId}/github/commits`
    ).then(data),

  githubBranches: projectId =>
    api.get(
      `/v1/projects/${projectId}/github/branches`
    ).then(data),

  githubCreateBranch: (projectId, value) =>
    api.post(
      `/v1/projects/${projectId}/github/branches`,
      value
    ).then(data),

  vercelDeployments: projectId =>
    api.get(
      `/v1/projects/${projectId}/vercel/deployments`
    ).then(data),

  vercelLogs: (projectId, deploymentId) =>
    api.get(
      `/v1/projects/${projectId}/vercel/deployments/${deploymentId}/logs`
    ).then(data),

  deployAll: (projectId, value = {}) =>
    api.post(
      `/v1/projects/${projectId}/deploy`,
      value
    ).then(data),

  renderDeploy: (projectId, value = {}) =>
    api.post(
      `/v1/projects/${projectId}/render/deploy`,
      value
    ).then(data),

  renderStatus: (projectId, value = {}) =>
    api.post(
      `/v1/projects/${projectId}/render/status`,
      value
    ).then(data),

  renderDeployments: projectId =>
    api.get(
      `/v1/projects/${projectId}/render/deployments`
    ).then(data),

  renderLogs: (projectId, type = "all") =>
    api.get(
      `/v1/projects/${projectId}/render/logs`,
      { params: { type } }
    ).then(data),

      vercelRollback: (projectId, deploymentId) =>
    api.post(`/v1/projects/${projectId}/vercel/deployments/${deploymentId}/rollback`).then(data),

  renderRollback: (projectId, deployId) =>
    api.post(`/v1/projects/${projectId}/render/deployments/${deployId}/rollback`).then(data),

  envVars: projectId =>
    api.get(`/v1/projects/${projectId}/env`).then(data),

  saveEnvVar: (projectId, value) =>
    api.put(`/v1/projects/${projectId}/env`, value).then(data),

  revealEnvVar: (projectId, varId) =>
    api.get(`/v1/projects/${projectId}/env/${varId}/reveal`).then(data),

  deleteEnvVar: (projectId, varId) =>
    api.delete(`/v1/projects/${projectId}/env/${varId}`).then(data),

  githubSetDefaultBranch: (projectId, value) =>
    api.put(
      `/v1/projects/${projectId}/github/branches/default`,
      value
    ).then(data)
};


// ==========================================
// USER PROFILE APIs
// ==========================================

export const templateApi = {
  list: () =>
    api.get("/v1/templates").then(data),

  saveFromProject: (projectId, value = {}) =>
    api.post(`/v1/templates/from-project/${projectId}`, value).then(data),

  remove: id =>
    api.delete(`/v1/templates/${id}`).then(data)
};


export const profileApi = {
  get: () =>
    api.get("/v1/me/profile").then(data),

  update: value =>
    api.put("/v1/me/profile", value).then(data),

  changePassword: value =>
    api.put("/v1/me/password", value).then(data),

  aiUsage: () =>
    api.get("/v1/me/ai-usage").then(data),

  setupTwoFactor: () =>
    api.post("/v1/me/2fa/setup").then(data),

  enableTwoFactor: code =>
    api.post(
      "/v1/me/2fa/enable",
      { code }
    ).then(data),

  disableTwoFactor: value =>
    api.post(
      "/v1/me/2fa/disable",
      value
    ).then(data)
};


// ==========================================
// INTEGRATION CREDENTIAL APIs
// ==========================================

export const credentialApi = {
  save: value =>
    api.post(
      "/v1/me/credentials",
      value
    ).then(data),

  status: () =>
    api.get(
      "/v1/me/credentials/status"
    ).then(data)
};


// ==========================================
// NOTIFICATION APIs
// ==========================================

export const notificationApi = {

  // Fetch latest notifications
  list: () =>
    api.get(
      "/v1/notifications"
    ).then(data),

  // Refresh notifications
  refresh: () =>
    api.get(
      "/v1/notifications"
    ).then(data),

  // Mark one notification as read
  markRead: id =>
    api.put(
      `/v1/notifications/${id}/read`
    ).then(data),

  // Mark all notifications as read
  markAllRead: () =>
    api.put(
      "/v1/notifications/read-all"
    ).then(data),

  // Delete one notification
  remove: id =>
    api.delete(
      `/v1/notifications/${id}`
    ).then(data),

  // Delete all notifications for current user
  clearAll: () =>
    api.delete(
      "/v1/notifications"
    ).then(data)
};
