
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Github,
  UploadCloud,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  FolderGit2,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Settings2,
  Search,
  Grid2X2,
  List as ListIcon,
  ChevronLeft,
  ChevronRight
} from "lucide-react";

import { Link, useNavigate } from "react-router-dom";

import PageHeader from "../components/PageHeader";
import { useApp } from "../context/AppContext";
import PageSizeSelect, { usePageSize, resolvePageSize } from "../components/PageSizeSelect";
import { credentialApi } from "../services/api";

import "./GitHubPages.css";

const VIEW_STORAGE_KEY = "githubViewMode";

const getErrorMessage = error =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  error?.message ||
  "Something went wrong.";

const getResponseData = response =>
  response?.data?.data ||
  response?.data ||
  response;

const normalizeStatus = value =>
  String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[ -]+/g, "_");

const isGeneratedProject = project =>
  ["GENERATED", "PUSHED", "DEPLOYED"].includes(
    normalizeStatus(project?.status)
  );

const getRepositoryUrl = project =>
  project?.githubUrl ||
  project?.github_url ||
  "";

const getRepositoryName = project =>
  (project?.name || "project")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const getProjectDate = project => {
  const value = new Date(
    project?.updatedAt ||
    project?.createdAt ||
    0
  ).getTime();

  return Number.isNaN(value) ? 0 : value;
};

const getCreatedDate = project => {
  const value = new Date(
    project?.createdAt || 0
  ).getTime();

  return Number.isNaN(value) ? 0 : value;
};

const getInitialView = () => {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    return saved === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
};

export default function GitHub() {
  // Only the user's own projects: shared projects use the owner's GitHub.
  const { ownedProjects: projects = [], notify } = useApp();
  const navigate = useNavigate();

  const [connected, setConnected] = useState(false);
  const [checking, setChecking] = useState(true);

  const [token, setToken] = useState("");
  const [savingToken, setSavingToken] = useState(false);
  const [showTokenForm, setShowTokenForm] = useState(false);

  const [privateRepo, setPrivateRepo] = useState(true);

  // Project browsing
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState(getInitialView);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSizeSetting, setPageSizeSetting] = usePageSize("ca_page_size_github", 8);

  const generatedProjects = useMemo(
    () =>
      (Array.isArray(projects) ? projects : [])
        .filter(isGeneratedProject),
    [projects]
  );

  const pushedProjects = useMemo(
    () =>
      generatedProjects.filter(project =>
        Boolean(getRepositoryUrl(project))
      ),
    [generatedProjects]
  );

  // Search and sorting
  const filteredProjects = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return [...generatedProjects]
      .filter(project => {
        return (
          !query ||
          String(project.name || "")
            .toLowerCase()
            .includes(query) ||
          String(project.description || "")
            .toLowerCase()
            .includes(query)
        );
      })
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
      console.error("Unable to save GitHub view preference:", error);
    }
  };

  // Reset pagination after filtering or sorting
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, sortBy]);

  // GitHub connection status
  const loadConnectionStatus = useCallback(async () => {
    setChecking(true);

    try {
      const response = await credentialApi.status();
      const result = getResponseData(response);

      setConnected(Boolean(result?.github));
    } catch (error) {
      console.error("GitHub status error:", error);
      setConnected(false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    loadConnectionStatus();
  }, [loadConnectionStatus]);

  // Save GitHub token
  async function saveToken(event) {
    event.preventDefault();

    if (!token.trim()) {
      notify("Enter your GitHub personal access token.");
      return;
    }

    setSavingToken(true);

    try {
      const response = await credentialApi.save({
        githubToken: token.trim()
      });

      const result = getResponseData(response);

      setConnected(Boolean(result?.github));
      setToken("");
      setShowTokenForm(false);

      notify("GitHub token saved securely.");

      await loadConnectionStatus();
    } catch (error) {
      notify(getErrorMessage(error));
    } finally {
      setSavingToken(false);
    }
  }

  // Open Manage Git first.
  // Actual push happens inside ManageGit.jsx.
  function openManageGit(project) {
    if (!connected) {
      notify("Connect your GitHub account first.");
      setShowTokenForm(true);
      return;
    }

    navigate(`/github/manage/${project.id}`, {
      state: {
        projectId: project.id,
        projectName: project.name,
        privateRepository: privateRepo
      }
    });
  }

  return (
    <div className="github-page">

      <PageHeader
        title="GitHub Integration"
        description="Manage your GitHub account and project repositories."
      />

      {/* GitHub Account */}
      <section className="github-account-card">

        <div className="github-account-main">

          <div className="github-account-icon">
            <Github size={27} />
          </div>

          <div className="github-account-details">

            <span className="github-eyebrow">
              GITHUB ACCOUNT
            </span>

            <h2>GitHub Account & Token Management</h2>

            <p>
              Connect your GitHub account to push and manage
              your generated projects.
            </p>

            <div className="github-connection-line">
              {checking ? (
                <>
                  <LoaderCircle
                    size={14}
                    className="github-spin"
                  />
                  Checking connection...
                </>
              ) : connected ? (
                <>
                  <CheckCircle2 size={15} />
                  Your GitHub account is connected successfully.
                </>
              ) : (
                <>
                  <AlertCircle size={15} />
                  GitHub account is not connected.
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
              {connected ? "Update Token" : "Connect GitHub"}
            </button>

            <button
              type="button"
              className="github-button github-button-outline"
              onClick={loadConnectionStatus}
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

            <div>
              <h3>
                {connected
                  ? "Update GitHub Personal Access Token"
                  : "Connect Your GitHub Account"}
              </h3>

              <p>
                Enter a GitHub personal access token with
                repository permissions required to create
                and update repositories.
              </p>
            </div>

            <label htmlFor="github-token">
              GitHub Personal Access Token
            </label>

            <input
              id="github-token"
              type="password"
              autoComplete="new-password"
              placeholder="Enter your GitHub token"
              value={token}
              onChange={event => setToken(event.target.value)}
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
                    <LoaderCircle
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

      {/* Repository visibility */}
      <section className="github-visibility-card">

        <div className="github-visibility-icon">
          <Settings2 size={18} />
        </div>

        <div className="github-visibility-copy">
          <b>Default repository visibility</b>
          <small>
            Choose whether newly created repositories should
            be private. Existing repositories retain their
            current visibility.
          </small>
        </div>

        <label className="github-switch">
          <input
            type="checkbox"
            checked={privateRepo}
            onChange={event =>
              setPrivateRepo(event.target.checked)
            }
          />
          <span />
        </label>

        <strong>
          {privateRepo ? "Private" : "Public"}
        </strong>

      </section>

      {/* Projects */}
      <section className="github-project-section">

        <div className="github-section-heading">

          <div>
            <span className="github-eyebrow">
              REPOSITORY MANAGEMENT
            </span>

            <h2>Your Projects</h2>

            <p>
              Manage GitHub repositories for your generated projects.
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

            <Link
              to="/create-project"
              className="github-button github-button-primary"
            >
              Create Project
            </Link>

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
                  placeholder="Search projects by name or description..."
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
              {" · "}
              {pushedProjects.length} pushed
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

                  const repositoryUrl = getRepositoryUrl(project);
                  const isPushed = Boolean(repositoryUrl);

                  return (
                    <article
                      className="github-project-card"
                      key={project.id}
                    >

                      <div className="github-project-icon">
                        <Github size={21} />
                      </div>

                      <div className="github-project-info">

                        <div className="github-project-title">

                          <h3>
                            {project.name || "Untitled Project"}
                          </h3>

                          <span
                            className={
                              isPushed
                                ? "github-status github-status-connected"
                                : "github-status github-status-pending"
                            }
                          >
                            <i />
                            {isPushed
                              ? "Repository linked"
                              : "Not pushed"}
                          </span>

                        </div>

                        <p>
                          {project.description ||
                            "No project description available."}
                        </p>

                        <div className="github-repository-name">

                          <Github size={13} />

                          <span>
                            {isPushed
                              ? repositoryUrl.replace(
                                  /^https:\/\/github\.com\//,
                                  ""
                                )
                              : getRepositoryName(project)}
                          </span>

                        </div>

                      </div>

                      <div className="github-project-actions">

                        {isPushed && (
                          <a
                            className="github-button github-button-outline"
                            href={repositoryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink size={15} />
                            View
                          </a>
                        )}

                        <button
                          type="button"
                          className="github-button github-button-primary"
                          disabled={!connected}
                          onClick={() => openManageGit(project)}
                        >
                          <UploadCloud size={15} />
                          {isPushed ? "Push Changes" : "Push"}
                        </button>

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
          <b>Your credentials are protected</b>

          <p>
            GitHub tokens are stored encrypted on the backend.
            The frontend never receives or displays the
            decrypted token.
          </p>
        </div>

      </div>

    </div>
  );
}
