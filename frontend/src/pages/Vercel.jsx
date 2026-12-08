
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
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
  RefreshCw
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

const POLL_INTERVAL_MS = 4000;
const POLL_MAX_ATTEMPTS = 60;
const VIEW_STORAGE_KEY = "vercelViewMode";

const getErrorMessage = error =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  error?.message ||
  "Vercel request failed.";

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

  const {
    projects,
    setProjects,
    notify
  } = useApp();

  // Vercel connection
  const [connected, setConnected] = useState(false);
  const [checking, setChecking] = useState(true);

  const [token, setToken] = useState("");
  const [savingToken, setSavingToken] = useState(false);
  const [showTokenForm, setShowTokenForm] = useState(false);

  // Project browsing
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState(getInitialView);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSizeSetting, setPageSizeSetting] = usePageSize("ca_page_size_vercel", 8);

  // Deployment execution (per project)
  const [deployingId, setDeployingId] = useState(null);

  const pollTimer = useRef(null);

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

        // Recently Updated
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
      console.error("Unable to save Vercel view preference:", error);
    }
  };

  // Reset pagination after search or sort
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, sortBy]);

  // Stop deployment polling
  const stopPolling = useCallback(() => {
    if (pollTimer.current) {
      clearTimeout(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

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

  // Vercel connection status
  const loadStatus = useCallback(async () => {

    setChecking(true);

    try {
      const response = await credentialApi.status();
      const result = getResponseData(response);

      setConnected(Boolean(result?.vercel));

    } catch (error) {
      console.error("Vercel connection error:", error);
      setConnected(false);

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

  // Poll deployment status
  // Poll deployment status
const pollStatus = useCallback(
  (deploymentId, id, attempt = 1) => {
    stopPolling();

    pollTimer.current = setTimeout(async () => {
      try {
        const response = await integrationApi.deploymentStatus(
          id,
          { deploymentId }
        );

        const result = getResponseData(response);

        const state = normalizeStatus(result?.readyState);

        if (state === "READY") {
          const liveUrl = getLiveUrl(result?.deploymentUrl);

          updateProjectIntegration(id, {
            vercelStatus: "DEPLOYED",
            ...(liveUrl ? { liveUrl } : {})
          });

          notify("Deployment is live.");
          pollTimer.current = null;
          return;
        }

        if (["ERROR", "CANCELED", "CANCELLED"].includes(state)) {
          updateProjectIntegration(id, {
            vercelStatus: "FAILED"
          });

          notify("Vercel deployment failed. Check deployment logs.");
          pollTimer.current = null;
          return;
        }

        if (attempt < POLL_MAX_ATTEMPTS) {
          pollStatus(deploymentId, id, attempt + 1);
        } else {
          pollTimer.current = null;
          notify("Deployment is taking longer than expected. Check Vercel.");
        }
      } catch (error) {
        console.error("Deployment polling error:", error);

        if (attempt < POLL_MAX_ATTEMPTS) {
          pollStatus(deploymentId, id, attempt + 1);
        } else {
          pollTimer.current = null;
          notify("Could not retrieve deployment status.");
        }
      }
    }, POLL_INTERVAL_MS);
  },
  [stopPolling, updateProjectIntegration, notify]
);

  // The project card only opens the management page.
  // Deployment is started explicitly by the user from ManageVercel.
  function openManageDeployment(project) {
    if (!connected) {
      notify("Connect your Vercel account first.");
      setShowTokenForm(true);
      return;
    }

    if (!project?.id || !isGeneratedProject(project)) {
      notify("Select a successfully generated project.");
      return;
    }

    navigate(`/vercel/manage/${project.id}`, {
      state: {
        projectId: project.id,
        projectName: project.name
      }
    });
  }

  return (
    <div className="github-page vercel-page">

      <PageHeader
        title="Vercel Deployment"
        description="Manage and deploy your generated applications to Vercel."
      />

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

            <h2>Vercel Account & Token Management</h2>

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

                  const liveUrl =
                    project.liveUrl ||
                    (project.vercelDeploymentUrl || "");

                  const statusLabel =
                    getDeploymentLabel(project);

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
                            {statusLabel}
                          </span>

                        </div>

                        <p>
                          {project.description ||
                            "No project description available."}
                        </p>

                        <div className="github-repository-name">

                          <FolderGit2 size={13} />

                          <span>
                            {liveUrl
                              ? liveUrl.replace(/^https?:\/\//, "")
                              : "Ready for Vercel deployment"}
                          </span>

                        </div>

                      </div>

                      <div className="github-project-actions">
                        <button
                          type="button"
                          className="github-button github-button-primary"
                          onClick={() => openManageDeployment(project)}
                          disabled={!connected}
                        >
                          <Rocket size={15} />
                          {normalizeStatus(project.vercelStatus) === "DEPLOYED"
                            ? "Manage Deployment"
                            : normalizeStatus(project.vercelStatus) === "DEPLOYING"
                              ? "View Deployment"
                              : normalizeStatus(project.vercelStatus) === "FAILED"
                                ? "Retry Deployment"
                                : "Deploy Project"}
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
          <b>Your Vercel credentials are protected</b>

          <p>
            Vercel tokens are stored encrypted on the backend.
            Never commit tokens or environment secrets to
            generated repositories.
          </p>
        </div>

      </div>

    </div>
  );
}
