import React, { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Pencil,
  Save,
  X,
  Download,
  Github,
  Rocket,
  Code2,
  ExternalLink,
  Loader2,
  CheckCircle2,
  Globe,
  FileCode2,
  Info
} from "lucide-react";

import { getProjectStatusLabel } from "../constants/projectStatus";
import PageHeader from "../components/PageHeader";
import { useApp, isProjectOwner, isSharedWithOthers } from "../context/AppContext";
import { projectApi, credentialApi } from "../services/api";
import SharePanel from "../components/SharePanel";
import TestStatus from "../components/TestStatus";

export default function ProjectOverview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { projects, setProjects, notify } = useApp();

  const project = projects.find(
    item => String(item.id) === String(id)
  );

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [credentials, setCredentials] = useState({
    github: false,
    vercel: false,
    render: false
  });

  const [downloading, setDownloading] = useState(false);
  const [fileCount, setFileCount] = useState(0);

  useEffect(() => {
    if (!project) return;

    setName(project.name || "");
    setDescription(project.description || "");
  }, [project?.id, project?.name, project?.description]);

  useEffect(() => {
    if (!project) return;

    let active = true;

    async function loadPageData() {
      try {
        const [fileResponse, credentialResponse] =
          await Promise.all([
            projectApi.listFiles(id),
            credentialApi.status()
          ]);

        if (!active) return;

        const fileResult =
          fileResponse?.data?.data ??
          fileResponse?.data ??
          fileResponse;

        const files = Array.isArray(fileResult)
          ? fileResult
          : fileResult?.files || [];

        setFileCount(files.length);

        const credentialResult =
          credentialResponse?.data?.data ??
          credentialResponse?.data ??
          credentialResponse;

        setCredentials({
          github: Boolean(credentialResult?.github),
          vercel: Boolean(credentialResult?.vercel),
          render: Boolean(credentialResult?.render)
        });
      } catch (error) {
        console.error(
          "Unable to load project information:",
          error
        );
      }
    }

    loadPageData();

    return () => {
      active = false;
    };
  }, [id, project?.id]);

  function getResponseData(response) {
    return response?.data?.data ?? response?.data ?? response;
  }

  function getErrorMessage(error, fallback) {
    return (
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      fallback
    );
  }

  function createSlug(value) {
    return (value || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  // Navigation only. No GitHub API call or push happens here.
  function pushToGitHub() {
    navigate(`/github/manage/${id}`);
  }

  // Navigation only. No deployment API call happens here.
  function deployToVercel() {
    navigate(`/deployments/manage/${id}`);
  }

  if (!project) {
    return (
      <section className="panel">
        <h3>Project not found</h3>
        <p>
          This project may have been deleted or is unavailable.
        </p>

        <Link className="button primary" to="/projects">
          Back to My Projects
        </Link>
      </section>
    );
  }

  async function saveDetails() {
    if (!name.trim()) {
      notify("Project name is required.");
      return;
    }

    setSaving(true);

    try {
      const response = await projectApi.update(id, {
        name: name.trim(),
        description: description.trim()
      });

      const result = getResponseData(response);

      setProjects(previous =>
        previous.map(item =>
          String(item.id) === String(id)
            ? {
                ...item,
                ...result,
                name: name.trim(),
                description: description.trim()
              }
            : item
        )
      );

      setEditing(false);
      notify("Project details updated successfully.");
    } catch (error) {
      notify(
        getErrorMessage(
          error,
          "Unable to update project details."
        )
      );
    } finally {
      setSaving(false);
    }
  }

  function cancelEditing() {
    setName(project.name || "");
    setDescription(project.description || "");
    setEditing(false);
  }

  async function downloadZip() {
    setDownloading(true);

    try {
      const response = await projectApi.downloadZip(id);

      const blob = new Blob([response.data], {
        type: "application/zip"
      });

      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = `${createSlug(project.name) || "project"}.zip`;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      window.URL.revokeObjectURL(url);

      notify("Project ZIP downloaded successfully.");
    } catch (error) {
      notify(
        getErrorMessage(
          error,
          "Unable to download project ZIP."
        )
      );
    } finally {
      setDownloading(false);
    }
  }

  const projectSlug = createSlug(project.name);
  // Collaborators can open the workspace; owner-only actions are hidden.
  const isOwner = isProjectOwner(project);

  const requestEditAccess = async () => {
    try {
      await projectApi.requestEditAccess(project.id);
      notify("Edit access requested. The owner has been notified.", "success");
    } catch (error) {
      notify(error.response?.data?.message || "Unable to send the request.", "error");
    }
  };

  return (
    <>
      <PageHeader
        title="Project Management"
        description="Manage your project, source code and deployment."
        action={
          <Link className="button secondary" to="/projects">
            <ArrowLeft size={15} />
            My Projects
          </Link>
        }
      />

      <div className="project-overview-page">
        <section className="panel po-project-header">
          <div className="po-project-title">
            <div className="po-project-icon">
              <Code2 size={25} />
            </div>

            <div className="po-project-fields">
              {editing ? (
                <>
                  <input
                    className="po-name-input"
                    value={name}
                    onChange={event =>
                      setName(event.target.value)
                    }
                    placeholder="Project name"
                  />

                  <textarea
                    className="po-description-input"
                    value={description}
                    onChange={event =>
                      setDescription(event.target.value)
                    }
                    placeholder="Project description"
                    rows={2}
                  />
                </>
              ) : (
                <>
                  <h2>{project.name}</h2>
                  <p>
                    {project.description ||
                      "No project description added."}
                  </p>
                </>
              )}

              <span className="po-project-status">
                <CheckCircle2 size={13} />
                {getProjectStatusLabel(project.status)}
              </span>
            </div>

            <div className="po-title-actions">
              {!isOwner && (
                <span className="po-shared-badge" title={project.ownerEmail || ""}>
                  Shared · {project.role === "EDITOR" ? "Editor" : "Viewer"}
                  {project.ownerName ? ` · by ${project.ownerName}` : ""}
                </span>
              )}
              {isSharedWithOthers(project) && (
                <span className="po-shared-badge outgoing">
                  Shared with {project.collaboratorCount}{" "}
                  {project.collaboratorCount === 1 ? "person" : "people"}
                </span>
              )}
              {editing ? (
                <>
                  <button
                    className="button secondary"
                    onClick={cancelEditing}
                    disabled={saving}
                  >
                    <X size={14} />
                    Cancel
                  </button>

                  <button
                    className="button primary"
                    onClick={saveDetails}
                    disabled={saving}
                  >
                    {saving ? (
                      <Loader2
                        size={14}
                        className="po-spin"
                      />
                    ) : (
                      <Save size={14} />
                    )}
                    {saving ? "Saving..." : "Save"}
                  </button>
                </>
              ) : isOwner && (
                <button
                  className="button secondary"
                  onClick={() => setEditing(true)}
                >
                  <Pencil size={14} />
                  Edit
                </button>
              )}
            </div>
          </div>

          <div className="po-project-meta">
            <span>
              <FileCode2 size={14} />
              {fileCount} generated files
            </span>

            <span>
              <Globe size={14} />
              {getProjectStatusLabel(project.status)}
            </span>

            {project.githubUrl && (
              <a
                href={project.githubUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Github size={14} />
                GitHub repository
              </a>
            )}

            {project.liveUrl && (
              <a
                href={project.liveUrl}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={14} />
                Live frontend
              </a>
            )}

            {project.renderLiveUrl && (
              <a
                href={project.renderLiveUrl}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={14} />
                Live backend
              </a>
            )}
          </div>

          <div className="po-workspace-link">
            <Link
              className="button primary"
              to={`/projects/${id}/workspace`}
            >
              <Code2 size={15} />
              Open Code Workspace
            </Link>
          </div>
        </section>

        <section className="po-section">
          <div className="po-section-heading">
            <h3>Project Actions</h3>
            <p>
              {isOwner
                ? "Download, connect and publish your application."
                : "Download the source code of this shared project."}
            </p>
          </div>

          <div className={`po-action-grid ${!isOwner ? "po-receiver-grid" : ""}`}>
            {/* DOWNLOAD ZIP */}
            <article className="panel po-action-card">
              <div className="po-action-icon download">
                <Download size={22} />
              </div>

              <h3>Download ZIP</h3>

              <p>
                Download all generated source files in one ZIP archive.
              </p>

              <button
                className="button primary"
                onClick={downloadZip}
                disabled={downloading || fileCount === 0}
              >
                {downloading ? (
                  <Loader2
                    size={14}
                    className="po-spin"
                  />
                ) : (
                  <Download size={14} />
                )}

                {downloading
                  ? "Preparing..."
                  : "Download Project"}
              </button>
            </article>

            {/* RECEIVER: read-only links to the owner's repository and live site */}
            {!isOwner && <>
              <article className="panel po-action-card">
                <div className="po-action-icon github">
                  <Github size={22} />
                </div>

                <h3>View Git Repository</h3>

                <p>
                  {project.githubUrl
                    ? "Browse the source code on the owner's GitHub repository."
                    : "The owner has not pushed this project to GitHub yet."}
                </p>

                {project.githubUrl ? (
                  <a
                    className="button primary"
                    href={project.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Github size={14} />
                    View Git Repo
                  </a>
                ) : (
                  <button className="button primary" disabled>
                    <Github size={14} />
                    Not Available
                  </button>
                )}
              </article>

              <article className="panel po-action-card">
                <div className="po-action-icon preview">
                  <Globe size={22} />
                </div>

                <h3>View Live Site</h3>

                <p>
                  {project.liveUrl || project.renderLiveUrl
                    ? "Open the deployed application in a new tab."
                    : "The owner has not deployed this project yet."}
                </p>

                {project.liveUrl || project.renderLiveUrl ? (
                  <a
                    className="button primary"
                    href={project.liveUrl || project.renderLiveUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={14} />
                    View Live Site
                  </a>
                ) : (
                  <button className="button primary" disabled>
                    <Globe size={14} />
                    Not Deployed
                  </button>
                )}
              </article>
            </>}

            {/* GITHUB + DEPLOYMENT: owner only (they use the owner's credentials) */}
            {isOwner && <>
            <article className="panel po-action-card">
              <div className="po-action-icon github">
                <Github size={22} />
              </div>

              <h3>Push to GitHub</h3>

              <p>
                Open GitHub management to configure and push your
                project{" "}
                <strong>
                  {projectSlug || "project-name"}
                </strong>.
              </p>

              <p className="po-credential-status">
                {credentials.github
                  ? "GitHub credentials connected"
                  : "GitHub credentials not configured"}
              </p>

              <div className="po-action-buttons">
                <button
                  type="button"
                  className="button primary po-manage-git-action"
                  onClick={pushToGitHub}
                >
                  <Github size={14} />
                  {project.githubUrl
                    ? "Manage Git"
                    : "Push to GitHub"}
                </button>

                {project.githubUrl && (
                  <a
                    className="button secondary po-view-action"
                    href={project.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={14} />
                    View Repository
                  </a>
                )}
              </div>

              {!credentials.github && (
                <Link
                  to="/settings?highlight=github"
                  className="po-settings-link"
                >
                  Configure GitHub in Settings
                </Link>
              )}
            </article>

            {/* DEPLOYMENT (VERCEL + RENDER) */}
            <article className="panel po-action-card">
              <div className="po-action-icon vercel">
                <Rocket size={22} />
              </div>

              <h3>Deploy Project</h3>

              <p>
                Open deployment management to publish frontend and backend for{" "}
                <strong>
                  {projectSlug || "project-name"}
                </strong>.
              </p>

              <p className="po-credential-status">
                {credentials.vercel && credentials.render
                  ? "Vercel and Render credentials connected"
                  : credentials.vercel
                    ? "Vercel connected · Render not configured"
                    : credentials.render
                      ? "Render connected · Vercel not configured"
                      : "Deployment credentials not configured"}
              </p>

              <div className="po-action-buttons">
                <button
                  type="button"
                  className="button primary"
                  onClick={deployToVercel}
                >
                  <Rocket size={14} />
                  {project.liveUrl || project.renderLiveUrl
                    ? "Manage Deployment"
                    : "Deploy Project"}
                </button>

                {project.liveUrl && (
                  <a
                    className="button secondary po-view-action"
                    href={project.liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={14} />
                    View Deployment
                  </a>
                )}
              </div>

              {(!credentials.vercel || !credentials.render) && (
                <Link
                  to="/settings?highlight=vercel"
                  className="po-settings-link"
                >
                  Configure Deployment in Settings
                </Link>
              )}
            </article>

            </>}
          </div>

          {!isOwner && (
            <p className="po-receiver-note">
              <Info size={15} />
              {project.ownerName
                ? `${project.ownerName} owns this project. `
                : "This project was shared with you. "}
              GitHub, deployment, rename and delete are managed by the owner.
              {project.role === "VIEWER" && (
                <button type="button" className="button secondary small" style={{ marginLeft: 10 }} onClick={requestEditAccess}>
                  Request edit access
                </button>
              )}
            </p>
          )}
        </section>

        <section className="panel" style={{ padding: 16 }}>
          <TestStatus projectId={project.id} canRun={isOwner} />
        </section>

        <SharePanel project={project} />
      </div>
    </>
  );
}