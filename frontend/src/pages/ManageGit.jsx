
  import React, {
    useCallback,
    useEffect,
    useState
  } from "react";

  import {
    Github,
    ArrowLeft,
    ExternalLink,
    UploadCloud,
    GitBranch,
    FolderGit2,
    ShieldCheck,
    LoaderCircle,
    CheckCircle2,
    AlertCircle,
    GitCommitHorizontal,
    Plus,
    RefreshCw,
    X,
    Star
  } from "lucide-react";
  import ProjectNav from "../components/ProjectNav";

  import {
    Link,
    useNavigate,
    useParams
  } from "react-router-dom";

  import PageHeader from "../components/PageHeader";
  import { useApp, isProjectOwner } from "../context/AppContext";

  import {
    integrationApi,
    projectApi
  } from "../services/api";

  import "./GitHubPages.css";
  import "./GitHubConfirmDialog.css";

  const unwrap = response =>
    response?.data?.data ??
    response?.data ??
    response;

  const getRepositoryUrl = project =>
    project?.githubUrl ||
    project?.github_url ||
    "";

  const getErrorMessage = error =>
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    "Something went wrong.";

  const formatDate = value => {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Date unavailable";
    }

    return date.toLocaleString();
  };

  export default function ManageGit() {

    const { id } = useParams();
    const navigate = useNavigate();

    const {
      projects,
      setProjects,
      notify
    } = useApp();

    const contextProject = projects.find(
      item => String(item.id) === String(id)
    );

    const [project, setProject] = useState(
      contextProject || null
    );

    const [projectLoading, setProjectLoading] = useState(
      !contextProject
    );

    // Shared projects cannot be managed on GitHub by collaborators.
    useEffect(() => {
      if (project?.id && !isProjectOwner(project)) {
        notify("Only the project owner can manage GitHub for this project.", "warning");
        navigate(`/projects/${project.id}`, { replace: true });
      }
    }, [project, navigate, notify]);

    const [commits, setCommits] = useState([]);
    const [branches, setBranches] = useState([]);

    const [commitsLoading, setCommitsLoading] = useState(false);
    const [branchesLoading, setBranchesLoading] = useState(false);

    const [busy, setBusy] = useState(false);

    const [pushDialogOpen, setPushDialogOpen] = useState(false);

    // Push to a new branch and open a pull request instead of committing directly.
    const [asPullRequest, setAsPullRequest] = useState(false);
    const [pullRequestTitle, setPullRequestTitle] = useState("");

    const [selectedPushBranch, setSelectedPushBranch] = useState("");

    const [branchName, setBranchName] = useState("");
    const [sourceBranch, setSourceBranch] = useState("");

    const [creatingBranch, setCreatingBranch] = useState(false);

    const [lastResult, setLastResult] = useState(null);

    // Branch awaiting "set as default" confirmation.
    const [defaultCandidate, setDefaultCandidate] = useState(null);
    const [settingDefault, setSettingDefault] = useState(false);

    // --------------------------------------------------
    // PROJECT DETAILS
    // --------------------------------------------------

    useEffect(() => {

      let active = true;

      if (contextProject) {
        setProject(contextProject);
        setProjectLoading(false);
        return;
      }

      setProject(null);
      setProjectLoading(true);

      projectApi.get(id)

        .then(response => {

          if (!active) return;

          const result = unwrap(response);

          const fetchedProject =
            result?.project || result;

          if (!fetchedProject?.id) {
            throw new Error(
              "Project details could not be loaded."
            );
          }

          setProject(fetchedProject);

          setProjects(current => {

            const exists = current.some(
              item =>
                String(item.id) ===
                String(fetchedProject.id)
            );

            return exists
              ? current.map(item =>
                  String(item.id) ===
                  String(fetchedProject.id)
                    ? fetchedProject
                    : item
                )
              : [...current, fetchedProject];

          });

        })

        .catch(error => {

          if (active) {
            notify(getErrorMessage(error));
          }

        })

        .finally(() => {

          if (active) {
            setProjectLoading(false);
          }

        });

      return () => {
        active = false;
      };

    }, [id, contextProject, setProjects, notify]);

    // --------------------------------------------------
    // LOAD COMMITS
    // --------------------------------------------------

    const loadCommits = useCallback(async () => {

      setCommitsLoading(true);

      try {

        const response =
          await integrationApi.githubCommits(id);

        const result = unwrap(response);

        const list = Array.isArray(result)
          ? result
          : result?.commits || [];

        setCommits(list);

      } catch (error) {

        console.error(
          "Failed to load GitHub commits:",
          error
        );

        setCommits([]);

        throw error;

      } finally {

        setCommitsLoading(false);

      }

    }, [id]);

    // --------------------------------------------------
    // LOAD BRANCHES
    // --------------------------------------------------

    const loadBranches = useCallback(async () => {

      setBranchesLoading(true);

      try {

        const response =
          await integrationApi.githubBranches(id);

        const result = unwrap(response);

        const list = Array.isArray(result)
          ? result
          : result?.branches || [];

        setBranches(list);

        setSourceBranch(current => {

          if (
            current &&
            list.some(branch => branch.name === current)
          ) {
            return current;
          }

          return (
            list.find(branch => branch.defaultBranch)?.name ||
            list[0]?.name ||
            ""
          );

        });

        setSelectedPushBranch(current => {

          if (
            current &&
            list.some(branch => branch.name === current)
          ) {
            return current;
          }

          return (
            list.find(branch => branch.defaultBranch)?.name ||
            list[0]?.name ||
            ""
          );

        });

      } catch (error) {

        console.error(
          "Failed to load GitHub branches:",
          error
        );

        setBranches([]);

        throw error;

      } finally {

        setBranchesLoading(false);

      }

    }, [id]);

    // --------------------------------------------------
    // LOAD REPOSITORY DATA
    // --------------------------------------------------

    const repositoryUrl = getRepositoryUrl(project);

    const refreshRepositoryData = useCallback(async () => {

      if (!getRepositoryUrl(project)) {
        setCommits([]);
        setBranches([]);
        setSourceBranch("");
        setSelectedPushBranch("");
        return;
      }

      await Promise.allSettled([
        loadCommits(),
        loadBranches()
      ]);

    }, [project, loadCommits, loadBranches]);

    useEffect(() => {

      if (!project) return;

      if (!getRepositoryUrl(project)) {

        setCommits([]);
        setBranches([]);
        setSourceBranch("");
        setSelectedPushBranch("");

        setCommitsLoading(false);
        setBranchesLoading(false);

        return;
      }

      refreshRepositoryData();

    }, [project?.id, repositoryUrl, refreshRepositoryData]);

    // --------------------------------------------------
    // REPOSITORY INFORMATION
    // --------------------------------------------------

    const repositoryName = repositoryUrl
      ? repositoryUrl
          .replace(/\/$/, "")
          .split("/")
          .slice(-2)
          .join("/")
      : project?.name || "New GitHub Repository";

    const defaultBranch =
      branches.find(branch => branch.defaultBranch)?.name ||
      branches[0]?.name ||
      "";

    // --------------------------------------------------
    // PUSH PROJECT
    // --------------------------------------------------

    const pushUpdates = async () => {

      if (!project || busy) return;

      // Branch is required only for an existing repository.
      if (repositoryUrl && !selectedPushBranch) {

        notify("Please select a target branch.");

        return;
      }

      setBusy(true);
      setLastResult(null);

      try {

        const response = await integrationApi.githubPush(
          project.id,
          {
            privateRepository: true,

            ...(repositoryUrl && selectedPushBranch
              ? { branchName: selectedPushBranch }
              : {}),

            ...(repositoryUrl && asPullRequest
              ? { createPullRequest: true, pullRequestTitle: pullRequestTitle.trim() || undefined }
              : {})
          }
        );

        const result = unwrap(response);

        const updatedUrl =
          result?.repositoryUrl ||
          result?.repository_url ||
          result?.githubUrl ||
          result?.github_url ||
          repositoryUrl;

        if (!updatedUrl) {

          throw new Error(
            "Push completed but GitHub repository URL was not returned."
          );

        }

        const updatedProject = {

          ...project,

          githubUrl: updatedUrl,

          githubStatus: "PUSHED",

          status: "PUSHED"

        };

        // Update local project.
        setProject(updatedProject);

        // Update application context.
        setProjects(current =>
          current.map(item =>
            String(item.id) === String(project.id)
              ? updatedProject
              : item
          )
        );

        // Close any open dialog.
        setPushDialogOpen(false);

        setLastResult({

          success: true,

          message:
            result?.message ||
            (
              repositoryUrl
                ? "Project changes pushed successfully."
                : "GitHub repository created and project pushed successfully."
            ),

          commitSha:
            result?.commitSha ||
            result?.commit_sha ||
            "",

          pullRequestUrl: result?.pullRequestUrl || ""

        });

        notify(
          result?.pullRequestUrl
            ? "Pull request opened on GitHub."
            : repositoryUrl
              ? "Project changes pushed successfully."
              : "Project pushed to GitHub successfully.",
          "success"
        );

        // Automatically synchronize repository information.
        // The repository is now linked.
        await Promise.allSettled([

          loadCommits(),

          loadBranches()

        ]);

      } catch (error) {

        const message = getErrorMessage(error);

        setLastResult({

          success: false,

          message

        });

        notify(message);

      } finally {

        setBusy(false);

      }

    };

    // --------------------------------------------------
    // PUSH BUTTON BEHAVIOUR
    // --------------------------------------------------

    const handlePushClick = () => {

      if (!repositoryUrl) {

        // First push: directly create repository and push.
        // No branch selection is required.
        pushUpdates();

        return;
      }

      // Existing repository: open branch selection.
      if (branchesLoading) {

        notify(
          "Please wait while GitHub branches are loading."
        );

        return;
      }

      if (branches.length === 0) {

        notify(
          "No GitHub branches available. Refresh and try again."
        );

        return;
      }

      setSelectedPushBranch(
        defaultBranch || branches[0]?.name || ""
      );

      setPushDialogOpen(true);

    };

    // --------------------------------------------------
    // CLOSE PUSH DIALOG
    // --------------------------------------------------

    const closePushDialog = () => {

      if (busy) return;

      setPushDialogOpen(false);

    };

    // --------------------------------------------------
    // CREATE BRANCH
    // --------------------------------------------------

    const createBranch = async event => {

      event.preventDefault();

      if (!repositoryUrl) {

        notify("Push your project to GitHub first.");

        return;
      }

      if (!branchName.trim() || !sourceBranch) {

        notify(
          "Enter a branch name and select a source branch."
        );

        return;
      }

      setCreatingBranch(true);

      try {

        await integrationApi.githubCreateBranch(id, {

          branchName: branchName.trim(),

          sourceBranch

        });

        setBranchName("");

        notify("Branch created successfully.");

        await loadBranches();

      } catch (error) {

        notify(getErrorMessage(error));

      } finally {

        setCreatingBranch(false);

      }

    };

    // --------------------------------------------------
    // SET DEFAULT BRANCH (confirmed in a dialog)
    // --------------------------------------------------

    const confirmSetDefault = async () => {

      if (!defaultCandidate || settingDefault) return;

      setSettingDefault(true);

      try {

        await integrationApi.githubSetDefaultBranch(id, {
          branchName: defaultCandidate
        });

        // Reflect immediately; the reload below confirms from GitHub.
        setBranches(current =>
          current.map(branch => ({
            ...branch,
            defaultBranch: branch.name === defaultCandidate
          }))
        );

        notify(`"${defaultCandidate}" is now the default branch.`, "success");

        setDefaultCandidate(null);

        await loadBranches().catch(() => {});

      } catch (error) {

        notify(getErrorMessage(error), "error");

      } finally {

        setSettingDefault(false);

      }

    };

    // --------------------------------------------------
    // REFRESH
    // --------------------------------------------------

    const refreshRepository = async () => {

      if (!repositoryUrl) {

        notify(
          "Push your project to GitHub to initialize repository information."
        );

        return;
      }

      try {

        await refreshRepositoryData();

        notify("Repository information refreshed.");

      } catch {

        notify(
          "Unable to refresh repository information."
        );

      }

    };

    // --------------------------------------------------
    // LOADING
    // --------------------------------------------------

    if (projectLoading) {

      return (

        <div className="github-page">

          <PageHeader
            title="Manage Git"
            description="Loading project repository..."
          />

          <div className="github-loading">

            <LoaderCircle
              size={22}
              className="github-spin"
            />

            Loading project details...

          </div>

        </div>

      );

    }

    // --------------------------------------------------
    // PROJECT NOT FOUND
    // --------------------------------------------------

    if (!project) {

      return (

        <div className="github-page">

          <PageHeader
            title="Manage Git"
            description="Manage your project repository."
          />

          <div className="github-empty-state">

            <AlertCircle size={35} />

            <h3>Project not found</h3>

            <p>This project is not available.</p>

            <button
              type="button"
              className="github-button github-button-primary"
              onClick={() => navigate("/github")}
            >

              <ArrowLeft size={15} />

              Back to GitHub Integration

            </button>

          </div>

        </div>

      );

    }

    // --------------------------------------------------
    // MAIN MANAGE GIT PAGE
    // IMPORTANT: No early return for an unlinked repo.
    // Both new and existing projects use this UI.
    // --------------------------------------------------

    return (

      <div className="github-page">

        {/* Breadcrumb */}

        <div className="github-breadcrumb">

          <Link to="/github">
            GitHub Integration
          </Link>

          <span>/</span>

          <b>Manage Git</b>

        </div>

        <PageHeader
          title={project.name}
          description={
            repositoryUrl
              ? "Manage your project's GitHub repository and development branches."
              : "Push your generated project to GitHub and create a repository."
          }
        />

        <ProjectNav project={project} current="git" />

        {/* ------------------------------------------------
            REPOSITORY OVERVIEW
        ------------------------------------------------ */}

        <section className="github-repository-overview">

          <div className="github-repository-heading">

            <div className="github-repository-logo">

              <Github size={30} />

            </div>

            <div>

              <span className="github-eyebrow">

                {repositoryUrl
                  ? "GITHUB REPOSITORY"
                  : "NEW GITHUB REPOSITORY"}

              </span>

              <h2>{repositoryName}</h2>

              <p>

                {project.description ||
                  (
                    repositoryUrl
                      ? "Project repository"
                      : "Your generated project is ready to be pushed to GitHub."
                  )}

              </p>

            </div>

          </div>

          <div className="github-repository-actions">

            {repositoryUrl && (

              <a
                href={repositoryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="github-button github-button-outline"
              >

                <ExternalLink size={15} />

                Open GitHub Repository

              </a>

            )}

            <button
              type="button"
              className="github-button github-button-primary"
              onClick={handlePushClick}
              disabled={busy}
            >

              {busy ? (

                <>

                  <LoaderCircle
                    size={15}
                    className="github-spin"
                  />

                  Pushing...

                </>

              ) : (

                <>

                  <UploadCloud size={15} />

                  {repositoryUrl
                    ? "Push Changes"
                    : "Push"}

                </>

              )}

            </button>

          </div>

        </section>

        {/* ------------------------------------------------
            OVERVIEW CARDS
        ------------------------------------------------ */}

        <div className="github-overview-grid">

          {/* Repository */}

          <div className="github-overview-card">

            <div className="github-overview-icon">

              <FolderGit2 size={19} />

            </div>

            <div>

              <small>Repository</small>

              <b>

                {repositoryUrl
                  ? "Linked"
                  : "Not linked"}

              </b>

            </div>

            {repositoryUrl && (

              <CheckCircle2
                size={17}
                className="github-green"
              />

            )}

          </div>

          {/* Branches */}

          <div className="github-overview-card">

            <div className="github-overview-icon">

              <GitBranch size={19} />

            </div>

            <div>

              <small>Branches</small>

              <b>

                {!repositoryUrl
                  ? "Not initialized"
                  : branchesLoading
                    ? "Loading..."
                    : `${branches.length} branches`}

              </b>

            </div>

          </div>

          {/* Authentication */}

          <div className="github-overview-card">

            <div className="github-overview-icon">

              <ShieldCheck size={19} />

            </div>

            <div>

              <small>Authentication</small>

              <b>Saved GitHub token</b>

            </div>

          </div>

        </div>

        {/* ------------------------------------------------
            REPOSITORY MANAGEMENT
        ------------------------------------------------ */}

        <section className="github-manage-section">

          <div className="github-section-heading">

            <div>

              <span className="github-eyebrow">

                REPOSITORY ACTIONS

              </span>

              <h2>Repository Management</h2>

              <p>

                Review repository commits and manage development branches.

              </p>

            </div>

            <button
              type="button"
              className="github-button github-button-outline"
              onClick={refreshRepository}
              disabled={
                !repositoryUrl ||
                commitsLoading ||
                branchesLoading
              }
            >

              <RefreshCw size={14} />

              Refresh

            </button>

          </div>

          <div className="github-manage-grid">

            {/* ==========================================
                COMMIT HISTORY
            ========================================== */}

            <article className="github-manage-card">

              <div className="github-manage-card-icon">

                <GitCommitHorizontal size={22} />

              </div>

              <h3>Commit History</h3>

              <p>

                View recent commits, commit messages, authors and dates.

              </p>

              <div className="github-data-section">

                {!repositoryUrl ? (

                  <div className="github-no-data">

                    <Github size={22} />

                    <p>No commits yet.</p>

                    <small>

                      Push your project to GitHub to see commit history.

                    </small>

                  </div>

                ) : commitsLoading ? (

                  <div className="github-loading">

                    <LoaderCircle
                      size={17}
                      className="github-spin"
                    />

                    Loading commits...

                  </div>

                ) : commits.length === 0 ? (

                  <div className="github-no-data">

                    No commits found.

                  </div>

                ) : (

                  commits.map((commit, index) => (

                    <div
                      className="github-commit-item"
                      key={commit.sha || index}
                    >

                      <div className="github-commit-icon">

                        <GitCommitHorizontal size={16} />

                      </div>

                      <div className="github-commit-info">

                        <b>{commit.message}</b>

                        <small>

                          {commit.author || "Unknown author"} ·{" "}

                          {formatDate(commit.date)}

                        </small>

                        <code>

                          {(commit.sha || "").substring(0, 7)}

                        </code>

                      </div>

                      {commit.htmlUrl && (

                        <a
                          href={commit.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="github-icon-link"
                          title="View commit on GitHub"
                        >

                          <ExternalLink size={15} />

                        </a>

                      )}

                    </div>

                  ))

                )}

              </div>

            </article>

            {/* ==========================================
                BRANCH MANAGEMENT
            ========================================== */}

            <article className="github-manage-card">

              <div className="github-manage-card-icon">

                <GitBranch size={22} />

              </div>

              <h3>Branch Management</h3>

              <p>

                View existing branches and create new development branches.

              </p>

              {!repositoryUrl ? (

                <div className="github-no-data">

                  <GitBranch size={22} />

                  <p>No branches available yet.</p>

                  <small>

                    Branch management will be enabled after your first GitHub push.

                  </small>

                </div>

              ) : (

                <>

                  {/* Create branch */}

                  <form
                    className="github-branch-form"
                    onSubmit={createBranch}
                  >

                    <label htmlFor="github-source-branch">

                      Create from branch

                    </label>

                    <select
                      id="github-source-branch"
                      value={sourceBranch}
                      onChange={event =>
                        setSourceBranch(event.target.value)
                      }
                      disabled={
                        branchesLoading ||
                        branches.length === 0
                      }
                    >

                      {branches.length === 0 && (

                        <option value="">

                          No branches available

                        </option>

                      )}

                      {branches.map(branch => (

                        <option
                          key={branch.name}
                          value={branch.name}
                        >

                          {branch.name}

                        </option>

                      ))}

                    </select>

                    <label htmlFor="github-new-branch">

                      New branch name

                    </label>

                    <input
                      id="github-new-branch"
                      value={branchName}
                      onChange={event =>
                        setBranchName(event.target.value)
                      }
                      placeholder="feature/new-feature"
                      required
                      disabled={branches.length === 0}
                    />

                    <button
                      type="submit"
                      className="github-button github-button-primary"
                      disabled={
                        creatingBranch ||
                        branchesLoading ||
                        branches.length === 0
                      }
                    >

                      {creatingBranch ? (

                        <>

                          <LoaderCircle
                            size={14}
                            className="github-spin"
                          />

                          Creating...

                        </>

                      ) : (

                        <>

                          <Plus size={15} />

                          Create Branch

                        </>

                      )}

                    </button>

                  </form>

                  {/* Available branches */}

                  <div className="github-branch-list">

                    <b>Available branches</b>

                    {branchesLoading ? (

                      <div className="github-loading">

                        <LoaderCircle
                          size={16}
                          className="github-spin"
                        />

                        Loading branches...

                      </div>

                    ) : branches.length === 0 ? (

                      <div className="github-no-data">

                        No branches found.

                      </div>

                    ) : (

                      branches.map(branch => (

                        <div
                          className="github-branch-item"
                          key={branch.name}
                        >

                          <div>

                            <GitBranch size={15} />

                            <span>{branch.name}</span>

                            {branch.defaultBranch && (

                              <span className="github-default-label">

                                Default

                              </span>

                            )}

                          </div>

                          {!branch.defaultBranch && (

                            <button
                              type="button"
                              className="github-set-default"
                              onClick={() => setDefaultCandidate(branch.name)}
                              disabled={settingDefault}
                            >

                              <Star size={13} />

                              Set as default

                            </button>

                          )}

                        </div>

                      ))

                    )}

                  </div>

                </>

              )}

            </article>

          </div>

        </section>

        {/* ------------------------------------------------
            PUSH RESULT
        ------------------------------------------------ */}

        {lastResult && (

          <section
            className={
              lastResult.success
                ? "github-result github-result-success"
                : "github-result github-result-error"
            }
          >

            {lastResult.success ? (

              <CheckCircle2 size={19} />

            ) : (

              <AlertCircle size={19} />

            )}

            <div>

              <b>

                {lastResult.success
                  ? "Push completed"
                  : "Push failed"}

              </b>

              <p>{lastResult.message}</p>

              {lastResult.pullRequestUrl && (

                <a
                  className="github-button github-button-primary"
                  href={lastResult.pullRequestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ marginTop: 8 }}
                >
                  <ExternalLink size={14} /> View pull request
                </a>

              )}

              {lastResult.commitSha && (

                <small>

                  Commit SHA: {lastResult.commitSha}

                </small>

              )}

            </div>

          </section>

        )}

        {/* ------------------------------------------------
            BACK BUTTON
        ------------------------------------------------ */}

        <div className="github-back-link">

          <button
            type="button"
            className="github-button github-button-outline"
            onClick={() => navigate("/github")}
          >

            <ArrowLeft size={15} />

            Back to GitHub Integration

          </button>

        </div>

        {/* ------------------------------------------------
            EXISTING REPOSITORY PUSH DIALOG
            Only shown for repositories already linked.
        ------------------------------------------------ */}

        {pushDialogOpen && repositoryUrl && (

          <div
            className="github-modal-overlay"
            onMouseDown={event => {

              if (event.target === event.currentTarget) {
                closePushDialog();
              }

            }}
          >

            <section
              className="github-confirm-modal github-push-branch-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="github-push-branch-title"
            >

              <div className="github-modal-header">

                <div className="github-modal-icon">

                  <GitBranch size={23} />

                </div>

                <button
                  type="button"
                  className="github-modal-close"
                  onClick={closePushDialog}
                  disabled={busy}
                  aria-label="Close dialog"
                >

                  <X size={18} />

                </button>

              </div>

              <div className="github-modal-content">

                <span className="github-eyebrow">

                  GITHUB PUSH

                </span>

                <h2 id="github-push-branch-title">

                  Push Project Changes

                </h2>

                <p>

                  Select the branch where your latest project files should be pushed.

                </p>

                <div className="github-push-branch-field">

                  <label htmlFor="github-push-target-branch">

                    Target branch

                  </label>

                  <select
                    id="github-push-target-branch"
                    className="github-push-branch-select"
                    value={selectedPushBranch}
                    onChange={event =>
                      setSelectedPushBranch(event.target.value)
                    }
                    disabled={busy || branchesLoading}
                  >

                    {branches.map(branch => (

                      <option
                        key={branch.name}
                        value={branch.name}
                      >

                        {branch.name}

                        {branch.defaultBranch
                          ? " (default)"
                          : ""}

                      </option>

                    ))}

                  </select>

                </div>

                <label className="github-pr-toggle">

                  <input
                    type="checkbox"
                    checked={asPullRequest}
                    onChange={event => setAsPullRequest(event.target.checked)}
                    disabled={busy}
                  />

                  <span>
                    <b>Open a pull request instead</b>
                    <small>Commits to a new branch and opens a PR into <b>{selectedPushBranch || "the selected branch"}</b> for review.</small>
                  </span>

                </label>

                {asPullRequest && (

                  <input
                    className="github-push-branch-select"
                    value={pullRequestTitle}
                    onChange={event => setPullRequestTitle(event.target.value)}
                    placeholder="Pull request title (optional)"
                    maxLength={200}
                    disabled={busy}
                  />

                )}

              </div>

              <div className="github-modal-actions">

                <button
                  type="button"
                  className="github-button github-button-outline"
                  onClick={closePushDialog}
                  disabled={busy}
                >

                  Cancel

                </button>

                <button
                  type="button"
                  className="github-button github-button-primary"
                  onClick={pushUpdates}
                  disabled={
                    busy ||
                    branchesLoading ||
                    !selectedPushBranch
                  }
                >

                  {busy ? (

                    <>

                      <LoaderCircle
                        size={15}
                        className="github-spin"
                      />

                      Pushing...

                    </>

                  ) : (

                    <>

                      <UploadCloud size={15} />

                      {asPullRequest ? "Open Pull Request" : "Push Changes"}

                    </>

                  )}

                </button>

              </div>

            </section>

          </div>

        )}

        {/* ------------------------------------------------
            SET DEFAULT BRANCH CONFIRMATION
        ------------------------------------------------ */}

        {defaultCandidate && (

          <div
            className="ca-modal-overlay"
            onMouseDown={event => {
              if (event.target === event.currentTarget && !settingDefault) {
                setDefaultCandidate(null);
              }
            }}
          >

            <section
              className="ca-modal"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="default-branch-title"
            >

              <div className="ca-modal-icon"><Star size={22} /></div>

              <h2 id="default-branch-title">Set default branch?</h2>

              <p>
                Make <b>{defaultCandidate}</b> the default branch of <b>{repositoryName}</b>
                {defaultBranch ? <> instead of <b>{defaultBranch}</b></> : null}?
              </p>

              <p className="ca-modal-detail">
                One-click Push & Deploy, new pull requests and Vercel deployments will use this branch.
              </p>

              <div className="ca-modal-actions">

                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setDefaultCandidate(null)}
                  disabled={settingDefault}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="button primary"
                  onClick={confirmSetDefault}
                  disabled={settingDefault}
                >
                  {settingDefault ? <LoaderCircle size={14} className="github-spin" /> : <Star size={14} />}
                  {settingDefault ? "Updating..." : "Yes, set as default"}
                </button>

              </div>

            </section>

          </div>

        )}

      </div>

    );

  }
