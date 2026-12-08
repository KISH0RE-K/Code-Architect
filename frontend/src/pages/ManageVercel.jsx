
import React, {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import {
  ArrowLeft,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Rocket,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock3,
  Info
} from "lucide-react";

import { useNavigate, useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import ProjectNav from "../components/ProjectNav";
import DeploymentHistory from "../components/DeploymentHistory";
import { useApp } from "../context/AppContext";
import { integrationApi, projectApi } from "../services/api";
import "./GitHubPages.css";

const unwrap = response =>
  response?.data?.data ?? response?.data ?? response;

const statusOf = value =>
  String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[ -]+/g, "_");

const liveUrlOf = value => {
  if (!value) return "";

  return /^https?:\/\//i.test(value)
    ? value
    : `https://${value}`;
};

const errorOf = error =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  error?.message ||
  "Unable to process the Vercel deployment request.";

const getDeploymentId = (deployment, project) =>
  deployment?.deploymentId ||
  deployment?.id ||
  project?.vercelDeploymentId ||
  project?.deploymentId ||
  "";

const getDisplayStatus = (deployment, project) => {
  const apiState = statusOf(deployment?.readyState);

  if (apiState === "READY") return "DEPLOYED";

  if (["ERROR", "CANCELED", "CANCELLED"].includes(apiState)) {
    return "FAILED";
  }

  return statusOf(project?.vercelStatus) || "NOT_DEPLOYED";
};

export default function ManageVercel() {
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

  const [project, setProject] = useState(contextProject || null);
  const [loading, setLoading] = useState(!contextProject);
  const [working, setWorking] = useState(false);
  const [deployment, setDeployment] = useState(null);
  const [deploymentError, setDeploymentError] = useState("");
  const [showDeploymentInfo, setShowDeploymentInfo] = useState(false);

  const hydrationRequest = useRef(null);

  // Always fetch the latest project from the backend.
  // AppContext may contain an older project DTO without deployment details.
  useEffect(() => {
    let active = true;

    const loadProject = async () => {
      if (contextProject) {
        setProject(current => ({
          ...(current || {}),
          ...contextProject
        }));
      }

      setLoading(true);

      try {
        const response = await projectApi.get(id);
        const result = unwrap(response);
        const value = result?.project || result;

        if (!value?.id) {
          throw new Error("Project details could not be loaded.");
        }

        if (!active) return;

        // Backend data is authoritative; context is only a fallback for
        // optional fields that may not be included by older API responses.
        const mergedProject = {
          ...(contextProject || {}),
          ...value
        };

        setProject(mergedProject);

        setProjects(current => {
          const exists = current.some(
            item => String(item.id) === String(mergedProject.id)
          );

          return exists
            ? current.map(item =>
                String(item.id) === String(mergedProject.id)
                  ? { ...item, ...mergedProject }
                  : item
              )
            : [...current, mergedProject];
        });
      } catch (error) {
        if (active) {
          // Keep any project already available in context if the request fails.
          if (!contextProject) {
            setProject(null);
            notify(errorOf(error));
          } else {
            setProject(contextProject);
            notify(errorOf(error));
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    if (id) {
      loadProject();
    }

    return () => {
      active = false;
    };

    // Fetch again whenever the route ID changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Sync relevant context changes without depending on the whole object.
  useEffect(() => {
    if (!contextProject) return;

    setProject(current => {
      if (!current) return contextProject;

      if (
        current.vercelStatus === contextProject.vercelStatus &&
        current.vercelDeploymentId === contextProject.vercelDeploymentId &&
        current.liveUrl === contextProject.liveUrl &&
        current.vercelDeploymentUrl === contextProject.vercelDeploymentUrl
      ) {
        return current;
      }

      return {
        ...current,
        ...contextProject,
        vercelDeploymentId:
          contextProject.vercelDeploymentId ||
          current.vercelDeploymentId,
        liveUrl:
          contextProject.liveUrl ||
          current.liveUrl,
        vercelStatus:
          contextProject.vercelStatus ||
          current.vercelStatus
      };
    });
  }, [
    contextProject?.id,
    contextProject?.vercelStatus,
    contextProject?.vercelDeploymentId,
    contextProject?.liveUrl,
    contextProject?.vercelDeploymentUrl
  ]);

  // Update local project and AppContext together.
  const updateProject = useCallback(
    updates => {
      setProject(current =>
        current ? { ...current, ...updates } : current
      );

      setProjects(current =>
        current.map(item =>
          String(item.id) === String(id)
            ? { ...item, ...updates }
            : item
        )
      );
    },
    [id, setProjects]
  );

  // Apply a response received from the Vercel API.
  const applyDeploymentResult = useCallback(
    result => {
      setDeployment(result || null);

      const readyState = statusOf(result?.readyState);

      const deploymentId =
        result?.deploymentId || result?.id;

      const url = liveUrlOf(
        result?.deploymentUrl ||
        result?.url ||
        result?.alias
      );

      let vercelStatus = "DEPLOYING";

      if (readyState === "READY") {
        vercelStatus = "DEPLOYED";
      }

      if (
        ["ERROR", "CANCELED", "CANCELLED"].includes(readyState)
      ) {
        vercelStatus = "FAILED";
      }

      updateProject({
        vercelStatus,
        ...(deploymentId
          ? { vercelDeploymentId: deploymentId }
          : {}),
        ...(url
          ? { liveUrl: url }
          : {})
      });

      setDeploymentError(
        result?.errorMessage ||
        result?.error?.message ||
        ""
      );

      return {
        vercelStatus,
        deploymentId
      };
    },
    [updateProject]
  );

  // Restore latest deployment information after page reload.
  // The project must have a saved deployment ID.
  useEffect(() => {
    const deploymentId =
      project?.vercelDeploymentId ||
      project?.deploymentId;

    if (!project?.id || !deploymentId || deployment) {
      return undefined;
    }

    const requestKey = `${id}:${deploymentId}`;

    if (hydrationRequest.current === requestKey) {
      return undefined;
    }

    hydrationRequest.current = requestKey;

    let active = true;

    const restoreDeployment = async () => {
      try {
        const response = await integrationApi.deploymentStatus(
          id,
          { deploymentId }
        );

        if (!active) return;

        const result = unwrap(response);
        applyDeploymentResult(result);
      } catch (error) {
        if (!active) return;

        const message = errorOf(error);
        setDeploymentError(message);

        console.error(
          "Unable to restore Vercel deployment:",
          error
        );
      }
    };

    restoreDeployment();

    return () => {
      active = false;
    };
  }, [
    id,
    project?.id,
    project?.vercelDeploymentId,
    project?.deploymentId,
    deployment,
    applyDeploymentResult
  ]);

  // Start a new deployment only when the user clicks Deploy/Retry.
  const startDeployment = async () => {
    if (!project?.id || working) return;

    setWorking(true);
    setDeploymentError("");
    setShowDeploymentInfo(false);
    setDeployment(null);

    hydrationRequest.current = null;

    updateProject({
      vercelStatus: "DEPLOYING",
      liveUrl: ""
    });

    try {
      const response = await integrationApi.deploy(
        id,
        { production: true }
      );

      const result = unwrap(response);

      const {
        vercelStatus,
        deploymentId
      } = applyDeploymentResult(result);

      if (vercelStatus === "DEPLOYED") {
        notify("Vercel deployment is live.");
      } else if (vercelStatus === "FAILED") {
        notify("Vercel deployment failed.");
      } else {
        notify("Vercel deployment started.");

        if (!deploymentId) {
          setDeploymentError(
            "Vercel accepted the request but did not return a deployment ID."
          );
        }
      }
    } catch (error) {
      const message = errorOf(error);

      setDeploymentError(message);
      updateProject({ vercelStatus: "FAILED" });

      notify(message);
    } finally {
      setWorking(false);
    }
  };

  // Refresh existing deployment status.
  const refreshStatus = useCallback(async () => {
    const deploymentId = getDeploymentId(deployment, project);

    if (!deploymentId) {
      const message =
        "No deployment ID is available. Start a deployment first.";

      setDeploymentError(message);
      setShowDeploymentInfo(true);
      notify(message);
      return;
    }

    setWorking(true);
    setDeploymentError("");

    try {
      const response = await integrationApi.deploymentStatus(
        id,
        { deploymentId }
      );

      const result = unwrap(response);

      applyDeploymentResult(result);
      notify("Deployment status refreshed.");
    } catch (error) {
      const message = errorOf(error);

      setDeploymentError(message);
      setShowDeploymentInfo(true);
      notify(message);
    } finally {
      setWorking(false);
    }
  }, [
    id,
    deployment,
    project,
    applyDeploymentResult,
    notify
  ]);

  // Poll only while an existing deployment is still deploying.
  useEffect(() => {
    if (
      !project ||
      statusOf(project.vercelStatus) !== "DEPLOYING"
    ) {
      return undefined;
    }

    const deploymentId = getDeploymentId(deployment, project);

    if (!deploymentId) return undefined;

    let active = true;
    let timer = null;
    let requestInProgress = false;

    const checkStatus = async () => {
      if (!active || requestInProgress) return;

      requestInProgress = true;

      try {
        const response = await integrationApi.deploymentStatus(
          id,
          { deploymentId }
        );

        if (!active) return;

        const result = unwrap(response);
        const readyState = statusOf(result?.readyState);

        applyDeploymentResult(result);

        if (
          ["READY", "ERROR", "CANCELED", "CANCELLED"].includes(
            readyState
          )
        ) {
          return;
        }
      } catch (error) {
        console.error(
          "Vercel deployment polling failed:",
          error
        );
      } finally {
        requestInProgress = false;
      }

      if (active) {
        timer = setTimeout(checkStatus, 5000);
      }
    };

    timer = setTimeout(checkStatus, 5000);

    return () => {
      active = false;

      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [
    id,
    project?.id,
    project?.vercelStatus,
    project?.vercelDeploymentId,
    project?.deploymentId,
    deployment?.id,
    deployment?.deploymentId,
    applyDeploymentResult
  ]);

  if (loading) {
    return (
      <div className="github-page vercel-page">
        <PageHeader
          title="Manage Deployment"
          description="Loading project details..."
        />

        <Loader2 className="github-spin" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="github-page vercel-page">
        <PageHeader
          title="Manage Deployment"
          description="Project not found."
        />

        <button
          type="button"
          className="github-button github-button-outline"
          onClick={() => navigate("/vercel")}
        >
          <ArrowLeft size={15} />
          Back to Vercel Projects
        </button>
      </div>
    );
  }

  const status = getDisplayStatus(deployment, project);

  const deploymentId = getDeploymentId(
    deployment,
    project
  );

  const url = liveUrlOf(
    deployment?.deploymentUrl ||
    deployment?.url ||
    deployment?.alias ||
    project.liveUrl ||
    project.vercelDeploymentUrl
  );

  const ready = status === "DEPLOYED";
  const failed = status === "FAILED";
  const deploying = status === "DEPLOYING";

  const hasAttempt =
    Boolean(deploymentId) ||
    ["DEPLOYING", "FAILED", "DEPLOYED"].includes(status);

  let primaryLabel = "Deploy Project";

  if (deploying) primaryLabel = "Deploying...";
  else if (failed) primaryLabel = "Retry Deployment";
  else if (ready) primaryLabel = "Redeploy";

  const infoMessage =
    deploymentError ||
    (deploymentId
      ? "Deployment information is available. Use Refresh Status to retrieve the latest state."
      : "No deployment ID is saved for this project. Start a deployment to create one.");

  return (
    <div className="github-page vercel-page">

      <PageHeader
        title="Manage Deployment"
        description="Start, monitor, and manage this project's Vercel deployment."
      />

      <ProjectNav project={project} current="vercel" />

      <button
        type="button"
        className="github-button github-button-outline"
        onClick={() => navigate("/vercel")}
      >
        <ArrowLeft size={15} />
        Back to Vercel Projects
      </button>

      {/* Project information and primary actions */}
      <section
        className="github-account-card"
        style={{ marginTop: 18 }}
      >
        <div className="github-account-main">

          <div className="github-account-icon">
            <Globe size={25} />
          </div>

          <div className="github-account-details">

            <span className="github-eyebrow">
              VERCEL PROJECT
            </span>

            <h2>
              {project.name || "Untitled Project"}
            </h2>

            <p>
              {project.description ||
                "Manage deployment status and live application."}
            </p>

            <div className="github-connection-line">

              {ready ? (
                <>
                  <CheckCircle2 size={15} />
                  Production deployment is ready.
                </>
              ) : failed ? (
                <>
                  <AlertCircle size={15} />
                  Latest deployment failed.
                </>
              ) : deploying ? (
                <>
                  <Clock3 size={15} />
                  Deployment is in progress.
                </>
              ) : (
                <>
                  <Rocket size={15} />
                  This project has not been deployed yet.
                </>
              )}

            </div>
          </div>
        </div>

        {/* View Live Page and Retry/Redeploy */}
        <div
          className="github-project-actions"
          style={{
            marginTop: 20,
            justifyContent: "flex-end"
          }}
        >

          {url && (
            <a
              className="github-button github-button-outline"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={15} />
              View Live Page
            </a>
          )}

          <button
            type="button"
            className="github-button github-button-primary"
            onClick={startDeployment}
            disabled={working || deploying}
          >
            {working || deploying ? (
              <Loader2
                size={15}
                className="github-spin"
              />
            ) : ready ? (
              <RefreshCw size={15} />
            ) : (
              <Rocket size={15} />
            )}

            {primaryLabel}
          </button>

        </div>
      </section>

      {/* Latest deployment details */}
      <section className="github-account-card">

        <div
          className="github-section-heading"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12
          }}
        >

          <div>
            <span className="github-eyebrow">
              DEPLOYMENT DETAILS
            </span>

            <h2>Latest Deployment</h2>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12
            }}
          >

            <button
              type="button"
              className="github-button github-button-outline"
              onClick={refreshStatus}
              disabled={working}
            >
              <RefreshCw
                size={15}
                className={working ? "github-spin" : ""}
              />
              Refresh Status
            </button>

            {/* Clickable deployment information icon */}
            <button
              type="button"
              onClick={() =>
                setShowDeploymentInfo(value => !value)
              }
              title="View deployment information"
              aria-label="View deployment information"
              aria-expanded={showDeploymentInfo}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                border: "none",
                background: "transparent",
                padding: 4,
                cursor: "pointer",
                color: failed ? "#d97706" : "#64748b",
                borderRadius: 6
              }}
            >
              {failed ? (
                <AlertCircle size={23} />
              ) : deploying ? (
                <Loader2
                  className="github-spin"
                  size={23}
                />
              ) : ready ? (
                <CheckCircle2
                  color="#26945a"
                  size={23}
                />
              ) : (
                <Info size={23} />
              )}
            </button>

          </div>
        </div>

        {showDeploymentInfo && (
          <div
            className="github-result github-result-error"
            style={{ marginTop: 14 }}
          >
            <Info size={18} />

            <div>
              <b>Deployment information</b>
              <p>{infoMessage}</p>
            </div>
          </div>
        )}

        <div className="vercel-manage-details">

          <div>
            <small>Deployment status</small>
            <b>
              {status === "NOT_DEPLOYED"
                ? "NOT DEPLOYED"
                : status}
            </b>
          </div>

          <div>
            <small>Deployment ID</small>
            <b>{deploymentId || "Not available yet"}</b>
          </div>

          <div>
            <small>Vercel project</small>
            <b>
              {project.vercelProjectName ||
                project.name ||
                "Default project name"}
            </b>
          </div>

          <div>
            <small>Live URL</small>
            <b>{url || "Not available yet"}</b>
          </div>

        </div>

        {deploymentError && !showDeploymentInfo && (
          <div className="github-result github-result-error">
            <AlertCircle size={18} />

            <div>
              <b>Deployment information</b>
              <p>{deploymentError}</p>
            </div>
          </div>
        )}

        {!hasAttempt && (
          <p style={{ marginTop: 14, color: "#777" }}>
            No deployment has been started. Click Deploy Project
            when you are ready.
          </p>
        )}

      </section>

      {/* Past deployments + build logs; refreshes whenever the status changes. */}
      <DeploymentHistory projectId={project.id} refreshKey={`${status}:${deploymentId}`} />

      {/* Security information */}
      <div className="github-security-note">

        <ShieldCheck size={18} />

        <div>
          <b>Your Vercel credentials are protected</b>

          <p>
            Access tokens remain encrypted on the backend.
          </p>
        </div>

      </div>

    </div>
  );
}
