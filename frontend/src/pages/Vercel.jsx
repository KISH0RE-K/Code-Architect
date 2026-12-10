import React, {
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Rocket,
  Globe,
  Loader2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  KeyRound,
  Search,
  Grid2X2,
  List as ListIcon,
  ChevronLeft,
  ChevronRight,
  FolderGit2,
  RefreshCw,
  Server,
  Database
} from "lucide-react";

import { useNavigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { useApp } from "../context/AppContext";
import PageSizeSelect, { usePageSize, resolvePageSize } from "../components/PageSizeSelect";

import {
  credentialApi,
  integrationApi
} from "../services/api";

import "./GitHubPages.css";

const VIEW_STORAGE_KEY = "vercelViewMode";

const getErrorMessage = error =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  error?.message ||
  "Deployment request failed.";

const getResponseData = response =>
  response?.data?.data ||
  response?.data ||
  response;

const normalizeStatus = status =>
  String(status || "")
    .trim()
    .toUpperCase()
    .replace(/[ -]+/g, "_");

const isGeneratedProject = project =>
  [
    "GENERATED",
    "PUSHED",
    "DEPLOYED",
    "READY",
    "COMPLETED",
    "COMPLETE",
    "SUCCESS",
    "SUCCESSFUL"
  ].includes(normalizeStatus(project?.status));

const isDeployedProject = project =>
  normalizeStatus(project?.vercelStatus) === "DEPLOYED" &&
  Boolean(project?.liveUrl || project?.vercelDeploymentUrl);

const isRenderDeployed = project =>
  normalizeStatus(project?.renderStatus) === "DEPLOYED" &&
  Boolean(project?.renderLiveUrl);

const getProjectDate = project => {
  const date = new Date(
    project?.updatedAt ||
    project?.createdAt ||
    0
  ).getTime();

  return Number.isNaN(date) ? 0 : date;
};

const getCreatedDate = project => {
  const date = new Date(
    project?.createdAt || 0
  ).getTime();

  return Number.isNaN(date) ? 0 : date;
};

const getInitialView = () => {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    return saved === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
};

function getDeploymentLabel(project) {
  const status = normalizeStatus(project?.vercelStatus);

  if (status === "FAILED") {
    return "Deployment Failed";
  }

  if (isDeployedProject(project)) {
    return "Deployed";
  }

  if (status === "DEPLOYING") {
    return "Deploying";
  }

  return "Ready to Deploy";
}

function getLiveUrl(value) {
  if (!value) return "";

  return value.startsWith("http")
    ? value
    : `https://${value}`;
}

export default function Vercel() {
  const navigate = useNavigate();

  // Only the user's own projects: shared projects use the owner's deployment credentials.
  const {
    ownedProjects: projects,
    setProjects,
    notify
  } = useApp();

  // Vercel connection
  const [connected, setConnected] = useState(false);
  const [checking, setChecking] = useState(true);

  const [token, setToken] = useState("");
  const [savingToken, setSavingToken] = useState(false);
  const [showTokenForm, setShowTokenForm] = useState(false);

  // Render connection
  const [renderConnected, setRenderConnected] = useState(false);
  const [renderApiKey, setRenderApiKey] = useState("");
  const [savingRenderKey, setSavingRenderKey] = useState(false);
  const [showRenderForm, setShowRenderForm] = useState(false);

  // Optional TiDB Cloud runtime config (passed directly to Render; never saved to Git)
  const [showDbConfig, setShowDbConfig] = useState(false);
  const [dbConfig, setDbConfig] = useState({
    dbUrl: "",
    dbUsername: "",
    dbPassword: ""
  });

  // Project browsing
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState(getInitialView);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSizeSetting, setPageSizeSetting] = usePageSize("ca_page_size_vercel", 8);

  // Deployment execution (per project)
  const [deployingId, setDeployingId] = useState(null);

  // Only generated projects
  const generatedProjects = useMemo(
    () =>
      (Array.isArray(projects) ? projects : [])
        .filter(isGeneratedProject),
    [projects]
  );

  // Search and sorting
  const filteredProjects = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return [...generatedProjects]
      .filter(project =>
        !query ||
        String(project.name || "")
          .toLowerCase()
          .includes(query) ||
        String(project.description || "")
          .toLowerCase()
          .includes(query)
      )
      .sort((a, b) => {
        if (sortBy === "name") {
          return String(a.name || "").localeCompare(
            String(b.name || "")
          );
        }

        if (sortBy === "oldest") {
          return getCreatedDate(a) - getCreatedDate(b);
        }

        return getProjectDate(b) - getProjectDate(a);
      });
  }, [generatedProjects, searchTerm, sortBy]);

  const PAGE_SIZE = resolvePageSize(pageSizeSetting, filteredProjects.length);

  // Pagination
  const totalPages = Math.max(
    1,
    Math.ceil(filteredProjects.length / PAGE_SIZE)
  );

  const safePage = Math.min(currentPage, totalPages);

  const paginatedProjects = filteredProjects.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  // Persist Grid/List selection
  const handleViewChange = mode => {
    if (mode !== "grid" && mode !== "list") return;

    setViewMode(mode);

    try {
      localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch (error) {
      console.error("Unable to save Deployment view preference:", error);
    }
  };

  // Reset pagination after search or sort
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, sortBy]);

  // Update project integration information
  const updateProjectIntegration = useCallback(
    (id, updates) => {
      setProjects(previous =>
        previous.map(project =>
          String(project.id) === String(id)
            ? { ...project, ...updates }
            : project
        )
      );
    },
    [setProjects]
  );

  // Check Vercel & Render connection status
  const loadStatus = useCallback(async () => {
    setChecking(true);

    try {
      const response = await credentialApi.status();
      const result = getResponseData(response);

      setConnected(Boolean(result?.vercel));
      setRenderConnected(Boolean(result?.render));
    } catch (error) {
      console.error("Deployment connection error:", error);
      setConnected(false);
      setRenderConnected(false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Save Vercel token
  async function saveToken(event) {
    event.preventDefault();

    if (!token.trim()) {
      notify("Enter your Vercel access token.");
      return;
    }

    setSavingToken(true);

    try {
      const response = await credentialApi.save({
        vercelToken: token.trim()
      });

      const result = getResponseData(response);

      setConnected(Boolean(result?.vercel));
      setToken("");
      setShowTokenForm(false);

      notify("Vercel token saved securely.");
      await loadStatus();
    } catch (error) {
      notify(getErrorMessage(error));
    } finally {
      setSavingToken(false);
    }
  }

  // Save & verify Render API key
  async function saveRenderKey(event) {
    event.preventDefault();

    if (!renderApiKey.trim()) {
      notify("Enter your Render API key.");
      return;
    }

    setSavingRenderKey(true);

    try {
      const response = await credentialApi.save({
        renderApiKey: renderApiKey.trim()
      });

      const result = getResponseData(response);

      setRenderConnected(Boolean(result?.render));
      setRenderApiKey("");
      setShowRenderForm(false);

      notify("Render API key verified and saved securely.");
      await loadStatus();
    } catch (error) {
      notify(getErrorMessage(error));
    } finally {
      setSavingRenderKey(false);
    }
  }

  function openManageDeployment(project) {
    if (!connected && !renderConnected) {
      notify("Connect Vercel or Render first.");
      setShowTokenForm(true);
      return;
    }

    if (!project?.id || !isGeneratedProject(project)) {
      notify("Select a successfully generated project.");
      return;
    }

    navigate(`/deployments/manage/${project.id}`, {
      state: {
        projectId: project.id,
        projectName: project.name
      }
    });
  }

  async function deployProjectNow(project) {
    if (!connected && !renderConnected) {
      notify("Connect Vercel or Render first.");
      setShowTokenForm(true);
      return;
    }

    if (!project?.id || !isGeneratedProject(project)) {
      notify("Select a successfully generated project.");
      return;
    }

    setDeployingId(project.id);

    try {
      const payload = { production: true };
      if (dbConfig.dbUrl.trim()) payload.dbUrl = dbConfig.dbUrl.trim();
      if (dbConfig.dbUsername.trim()) payload.dbUsername = dbConfig.dbUsername.trim();
      if (dbConfig.dbPassword) payload.dbPassword = dbConfig.dbPassword;

      const response = await integrationApi.deployAll(project.id, payload);
      const result = getResponseData(response);

      const updates = {};
      if (result?.vercelSuccess && result?.vercel) {
        const ready = normalizeStatus(result.vercel.readyState);
        updates.vercelStatus = ready === "READY" ? "DEPLOYED" : "DEPLOYING";
        if (result.vercel.deploymentId) updates.vercelDeploymentId = result.vercel.deploymentId;
        if (result.vercel.deploymentUrl) updates.liveUrl = getLiveUrl(result.vercel.deploymentUrl);
        updates.vercelErrorMessage = null;
      } else if (result?.vercelError) {
        updates.vercelStatus = "FAILED";
        updates.vercelErrorMessage = result.vercelError;
      }

      if (result?.renderSuccess && result?.render) {
        updates.renderStatus = result.render.status || "DEPLOYING";
        if (result.render.serviceId) updates.renderServiceId = result.render.serviceId;
        if (result.render.serviceName) updates.renderServiceName = result.render.serviceName;
        if (result.render.deploymentId) updates.renderDeploymentId = result.render.deploymentId;
        if (result.render.deploymentUrl) updates.renderLiveUrl = result.render.deploymentUrl;
        if (result.render.branch) updates.renderBranch = result.render.branch;
        updates.renderErrorMessage = null;
      } else if (result?.renderError) {
        updates.renderStatus = "FAILED";
        updates.renderErrorMessage = result.renderError;
      }

      updateProjectIntegration(project.id, updates);

      if (result?.vercelSuccess && result?.renderSuccess) {
        notify("Frontend (Vercel) and Backend (Render) deployments started.");
      } else if (result?.vercelSuccess || result?.renderSuccess) {
        notify("Partial deployment started — check Manage Deployment for details.");
      } else {
        notify(result?.vercelError || result?.renderError || "Deployments could not be started.");
      }

      navigate(`/deployments/manage/${project.id}`, {
        state: {
          projectId: project.id,
          projectName: project.name,
          deployResult: result
        }
      });
    } catch (error) {
      notify(getErrorMessage(error));
    } finally {
      setDeployingId(null);
    }
  }

  return (
    <div className="github-page vercel-page">

      <PageHeader
        title="Deployment"
        description="Connect Vercel and Render to deploy generated frontend and backend apps together."
      />

      {/* Vercel + Render Account Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: 16
        }}
      >
        {/* Vercel Account */}
        <section className="github-account-card">

          <div className="github-account-main">

            <div className="github-account-icon">
              <Rocket size={25} />
            </div>

            <div className="github-account-details">

              <span className="github-eyebrow">
                VERCEL ACCOUNT
              </span>

              <h2>Vercel Account &amp; Token Management</h2>

              <p>
                Connect your Vercel account to deploy your
                generated frontend applications.
              </p>

              <div className="github-connection-line">

                {checking ? (
                  <>
                    <Loader2
                      size={14}
                      className="github-spin"
                    />
                    Checking connection...
                  </>
                ) : connected ? (
                  <>
                    <CheckCircle2 size={15} />
                    Your Vercel account is connected successfully.
                  </>
                ) : (
                  <>
                    <AlertCircle size={15} />
                    Vercel account is not connected.
                  </>
                )}

              </div>

            </div>
          </div>

          <div className="github-account-actions">

            {connected && (
              <div className="github-saved-token">

                <ShieldCheck size={17} />

                <div>
                  <b>Token saved securely</b>
                  <small>
                    Your token is encrypted on the server.
                  </small>
                </div>

                <span>••••••••••••••••</span>

              </div>
            )}

            <div className="github-account-buttons">

              <button
                type="button"
                className="github-button github-button-primary"
                onClick={() =>
                  setShowTokenForm(value => !value)
                }
              >
                <KeyRound size={15} />
                {connected ? "Update Token" : "Connect Vercel"}
              </button>

              <button
                type="button"
                className="github-button github-button-outline"
                onClick={loadStatus}
                disabled={checking}
              >
                <RefreshCw
                  size={15}
                  className={checking ? "github-spin" : ""}
                />
                Refresh Status
              </button>

            </div>
          </div>

          {showTokenForm && (
            <form
              className="github-token-form"
              onSubmit={saveToken}
            >

              <h3>
                {connected
                  ? "Update Vercel Access Token"
                  : "Connect Your Vercel Account"}
              </h3>

              <p>
                Enter your Vercel personal access token.
                It will be stored securely on the backend.
              </p>

              <label htmlFor="vercel-token">
                Vercel Access Token
              </label>

              <input
                id="vercel-token"
                type="password"
                autoComplete="new-password"
                placeholder="Enter your Vercel token"
                value={token}
                onChange={event =>
                  setToken(event.target.value)
                }
                required
              />

              <div className="github-token-actions">

                <button
                  type="button"
                  className="github-button github-button-outline"
                  onClick={() => {
                    setShowTokenForm(false);
                    setToken("");
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="github-button github-button-primary"
                  disabled={savingToken}
                >
                  {savingToken ? (
                    <>
                      <Loader2
                        size={15}
                        className="github-spin"
                      />
                      Saving...
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={15} />
                      Save Token
                    </>
                  )}
                </button>

              </div>
            </form>
          )}

        </section>

        {/* Render Account */}
        <section className="github-account-card">

          <div className="github-account-main">

            <div className="github-account-icon">
              <Server size={25} />
            </div>

            <div className="github-account-details">

              <span className="github-eyebrow">
                RENDER ACCOUNT
              </span>

              <h2>Render API Key &amp; Backend Deploy</h2>

              <p>
                Connect your Render account to deploy generated backend services automatically.
              </p>

              <div className="github-connection-line">

                {checking ? (
                  <>
                    <Loader2
                      size={14}
                      className="github-spin"
                    />
                    Checking connection...
                  </>
                ) : renderConnected ? (
                  <>
                    <CheckCircle2 size={15} />
                    Your Render account is connected successfully.
                  </>
                ) : (
                  <>
                    <AlertCircle size={15} />
                    Render account is not connected.
                  </>
                )}

              </div>

            </div>
          </div>

          <div className="github-account-actions">

            {renderConnected && (
              <div className="github-saved-token">

                <ShieldCheck size={17} />

                <div>
                  <b>API key saved securely</b>
                  <small>
                    Your Render API key is encrypted on the server.
                  </small>
                </div>

                <span>••••••••••••••••</span>

              </div>
            )}

            <div className="github-account-buttons">

              <button
                type="button"
                className="github-button github-button-primary"
                onClick={() =>
                  setShowRenderForm(value => !value)
                }
              >
                <KeyRound size={15} />
                {renderConnected ? "Update API Key" : "Connect Render"}
              </button>

              <button
                type="button"
                className="github-button github-button-outline"
                onClick={loadStatus}
                disabled={checking}
              >
                <RefreshCw
                  size={15}
                  className={checking ? "github-spin" : ""}
                />
                Refresh Status
              </button>

            </div>
          </div>

          {showRenderForm && (
            <form
              className="github-token-form"
              onSubmit={saveRenderKey}
            >

              <h3>
                {renderConnected
                  ? "Update Render API Key"
                  : "Connect Your Render Account"}
              </h3>

              <p>
                Enter your Render API key from Account Settings.
                It will be verified and encrypted on the backend.
              </p>

              <label htmlFor="render-api-key">
                Render API Key
              </label>

              <input
                id="render-api-key"
                type="password"
                autoComplete="new-password"
                placeholder="rnd_..."
                value={renderApiKey}
                onChange={event =>
                  setRenderApiKey(event.target.value)
                }
                required
              />

              <div className="github-token-actions">

                <button
                  type="button"
                  className="github-button github-button-outline"
                  onClick={() => {
                    setShowRenderForm(false);
                    setRenderApiKey("");
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="github-button github-button-primary"
                  disabled={savingRenderKey}
                >
                  {savingRenderKey ? (
                    <>
                      <Loader2
                        size={15}
                        className="github-spin"
                      />
                      Verifying...
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={15} />
                      Save Key
                    </>
                  )}
                </button>

              </div>
            </form>
          )}

        </section>

      </div>

      {/* Optional TiDB Cloud Database Config for Backend Deploy */}
      <section className="github-account-card">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Database size={18} />
            <div>
              <b>TiDB Cloud Database Settings (Optional)</b>
              <p style={{ margin: 0, fontSize: 13 }}>
                Pass DB_URL, DB_USERNAME, and DB_PASSWORD directly to Render without committing secrets.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="github-button github-button-outline"
            onClick={() => setShowDbConfig(value => !value)}
          >
            {showDbConfig ? "Hide DB Settings" : "Configure TiDB Cloud"}
          </button>
        </div>

        {showDbConfig && (
          <div className="github-token-form" style={{ marginTop: 14 }}>
            <label htmlFor="tidb-url">DB_URL (TiDB Cloud JDBC URL)</label>
            <input
              id="tidb-url"
              type="text"
              placeholder="jdbc:mysql://gateway01....prod.aws.tidbcloud.com:4000/mydb?sslMode=VERIFY_IDENTITY"
              value={dbConfig.dbUrl}
              onChange={event =>
                setDbConfig(cur => ({ ...cur, dbUrl: event.target.value }))
              }
            />

            <label htmlFor="tidb-user" style={{ marginTop: 10 }}>DB_USERNAME</label>
            <input
              id="tidb-user"
              type="text"
              placeholder="TiDB username"
              value={dbConfig.dbUsername}
              onChange={event =>
                setDbConfig(cur => ({ ...cur, dbUsername: event.target.value }))
              }
            />

            <label htmlFor="tidb-pass" style={{ marginTop: 10 }}>DB_PASSWORD</label>
            <input
              id="tidb-pass"
              type="password"
              autoComplete="new-password"
              placeholder="TiDB password"
              value={dbConfig.dbPassword}
              onChange={event =>
                setDbConfig(cur => ({ ...cur, dbPassword: event.target.value }))
              }
            />
          </div>
        )}
      </section>

      {/* Project Management */}
      <section className="github-project-section">

        <div className="github-section-heading">

          <div>
            <span className="github-eyebrow">
              DEPLOYMENT MANAGEMENT
            </span>

            <h2>Your Generated Projects</h2>

            <p>
              Deploy generated projects directly or manage existing deployments.
            </p>
          </div>

          <div className="github-project-count">
            <FolderGit2 size={17} />
            {generatedProjects.length} Projects
          </div>

        </div>

        {generatedProjects.length === 0 ? (

          <div className="github-empty-state">

            <FolderGit2 size={35} />

            <h3>No generated projects found</h3>

            <p>
              Projects will appear here after code generation completes.
            </p>

          </div>

        ) : (

          <>

            {/* Search, sorting and view controls */}
            <div className="github-project-toolbar">

              <label className="github-project-search">

                <Search size={16} />

                <input
                  type="search"
                  value={searchTerm}
                  onChange={event =>
                    setSearchTerm(event.target.value)
                  }
                  placeholder="Search generated projects..."
                />

                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    aria-label="Clear search"
                  >
                    ×
                  </button>
                )}

              </label>

              {/* Only three sorting options */}
              <select
                className="github-project-sort"
                value={sortBy}
                onChange={event =>
                  setSortBy(event.target.value)
                }
                aria-label="Sort projects"
              >
                <option value="newest">Recently Updated</option>
                <option value="oldest">Oldest First</option>
                <option value="name">Name A–Z</option>
              </select>

              <PageSizeSelect
                value={pageSizeSetting}
                onChange={value => { setPageSizeSetting(value); setCurrentPage(1); }}
              />

              {/* Original icon-based Grid/List UI */}
              <div
                className="github-view-toggle"
                role="group"
                aria-label="Project view"
              >

                <button
                  type="button"
                  className={viewMode === "grid" ? "active" : ""}
                  onClick={() => handleViewChange("grid")}
                  aria-label="Grid view"
                  title="Grid view"
                >
                  <Grid2X2 size={16} />
                </button>

                <button
                  type="button"
                  className={viewMode === "list" ? "active" : ""}
                  onClick={() => handleViewChange("list")}
                  aria-label="List view"
                  title="List view"
                >
                  <ListIcon size={17} />
                </button>

              </div>

            </div>

            <div className="vercel-results-count">
              {filteredProjects.length}{" "}
              {filteredProjects.length === 1
                ? "project"
                : "projects"}
            </div>

            {paginatedProjects.length === 0 ? (

              <div className="github-empty-state">

                <Search size={30} />

                <h3>No matching projects</h3>

                <p>
                  Try another project name or description.
                </p>

                <button
                  type="button"
                  className="github-button github-button-outline"
                  onClick={() => setSearchTerm("")}
                >
                  Clear Search
                </button>

              </div>

            ) : (

              <div
                className={`github-project-list ${
                  viewMode === "grid"
                    ? "is-grid"
                    : "is-list"
                }`}
              >

                {paginatedProjects.map(project => {
                  const deployed = isDeployedProject(project);
                  const renderDeployed = isRenderDeployed(project);

                  const liveUrl =
                    project.liveUrl ||
                    (project.vercelDeploymentUrl || "");
                  const backendUrl = project.renderLiveUrl || "";

                  const statusLabel =
                    getDeploymentLabel(project);
                  const busy = deployingId === project.id;

                  return (
                    <article
                      className="github-project-card vercel-project-card"
                      key={project.id}
                    >
                      <div className="github-project-icon">
                        <Globe size={21} />
                      </div>

                      <div className="github-project-info">

                        <div className="github-project-title">

                          <h3>
                            {project.name || "Untitled Project"}
                          </h3>

                          <span
                            className={`github-status ${
                              deployed
                                ? "github-status-connected"
                                : "github-status-pending"
                            }`}
                          >
                            <i />
                            Frontend: {statusLabel}
                          </span>

                          {project.renderStatus && project.renderStatus !== "NOT_DEPLOYED" && (
                            <span
                              className={`github-status ${
                                renderDeployed
                                  ? "github-status-connected"
                                  : "github-status-pending"
                              }`}
                            >
                              <i />
                              Backend: {project.renderStatus}
                            </span>
                          )}

                        </div>

                        <p>
                          {project.description ||
                            "No project description available."}
                        </p>

                        <div className="github-repository-name">

                          <FolderGit2 size={13} />

                          <span>
                            {liveUrl
                              ? `FE: ${liveUrl.replace(/^https?:\/\//, "")}`
                              : "Ready for Vercel & Render deployment"}
                            {backendUrl ? ` · BE: ${backendUrl.replace(/^https?:\/\//, "")}` : ""}
                          </span>

                        </div>

                      </div>

                      <div className="github-project-actions">
                        

                        <button
                          type="button"
                          className="github-button github-button-outline"
                          onClick={() => openManageDeployment(project)}
                          disabled={!connected && !renderConnected}
                        >
                          Manage Deployment
                        </button>

                        {deployed && liveUrl && (
                          <a
                            className="github-button github-button-outline"
                            href={getLiveUrl(liveUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink size={15} />
                            View Live
                          </a>
                        )}
                      </div>

                    </article>
                  );
                })}

              </div>
            )}

            {/* Pagination */}
            <div className="github-pagination">

              <span>
                Showing{" "}
                {filteredProjects.length === 0
                  ? 0
                  : (safePage - 1) * PAGE_SIZE + 1}
                –
                {Math.min(
                  safePage * PAGE_SIZE,
                  filteredProjects.length
                )}{" "}
                of {filteredProjects.length} projects
              </span>

              <div>

                <button
                  type="button"
                  className="github-button github-button-outline"
                  onClick={() =>
                    setCurrentPage(page =>
                      Math.max(1, page - 1)
                    )
                  }
                  disabled={safePage <= 1}
                >
                  <ChevronLeft size={14} />
                  Previous
                </button>

                <span className="github-page-number">
                  {safePage} / {totalPages}
                </span>

                <button
                  type="button"
                  className="github-button github-button-outline"
                  onClick={() =>
                    setCurrentPage(page =>
                      Math.min(totalPages, page + 1)
                    )
                  }
                  disabled={safePage >= totalPages}
                >
                  Next
                  <ChevronRight size={14} />
                </button>

              </div>

            </div>

          </>
        )}

      </section>

      {/* Security Information */}
      <div className="github-security-note">

        <ShieldCheck size={18} />

        <div>
          <b>Your deployment credentials are protected</b>

          <p>
            Vercel and Render tokens remain encrypted on the backend.
            Never commit tokens or environment secrets to
            generated repositories.
          </p>
        </div>

      </div>

    </div>
  );
}