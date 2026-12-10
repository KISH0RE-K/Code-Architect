
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Database,
  Globe,
  Loader2,
  Server,
  ShieldCheck
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import ProjectNav from "../components/ProjectNav";
import DeploymentPanel from "../components/DeploymentPanel";
import EnvVarsPanel from "../components/EnvVarsPanel";
import { useApp, isProjectOwner } from "../context/AppContext";
import { integrationApi, projectApi } from "../services/api";
import "./GitHubPages.css";

const unwrap = response => response?.data?.data ?? response?.data ?? response;

const statusOf = value =>
  String(value || "").trim().toUpperCase().replace(/[ -]+/g, "_");

const liveUrlOf = value => {
  if (!value) return "";
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
};

const errorOf = (error, fallback = "Unable to process deployment request.") =>
  error?.response?.data?.message || error?.response?.data?.error || error?.message || fallback;

const formatTime = value => {
  if (!value) return "";
  const date = new Date(Date.parse(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

const RENDER_LOG_TABS = [
  { value: "all", label: "All" },
  { value: "build", label: "Build" },
  { value: "app", label: "Runtime" }
];

const getVercelId = (deployment, project) =>
  deployment?.deploymentId || deployment?.id || project?.vercelDeploymentId || project?.deploymentId || "";

const getVercelStatus = (deployment, project) => {
  const apiState = statusOf(deployment?.readyState);
  if (apiState === "READY") return "DEPLOYED";
  if (["ERROR", "CANCELED", "CANCELLED"].includes(apiState)) return "FAILED";
  return statusOf(project?.vercelStatus) || "NOT_DEPLOYED";
};

const getRenderStatus = (renderState, project) =>
  statusOf(renderState?.status) || statusOf(project?.renderStatus) || "NOT_DEPLOYED";

export default function ManageVercel() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { projects, setProjects, notify } = useApp();

  const contextProject = projects.find(item => String(item.id) === String(id));
  const [project, setProject] = useState(contextProject || null);
  const [loading, setLoading] = useState(!contextProject);

  // Shared projects cannot be deployed by collaborators.
  useEffect(() => {
    if (project?.id && !isProjectOwner(project)) {
      notify("Only the project owner can manage deployment for this project.", "warning");
      navigate(`/projects/${project.id}`, { replace: true });
    }
  }, [project, navigate, notify]);

  const [vercelWorking, setVercelWorking] = useState(false);
  const [vercelDeploy, setVercelDeploy] = useState(null);
  const [vercelError, setVercelError] = useState("");
  const [vercelInfoOpen, setVercelInfoOpen] = useState(false);

  const [renderWorking, setRenderWorking] = useState(false);
  const [renderDeploy, setRenderDeploy] = useState(null);
  const [renderError, setRenderError] = useState("");
  const [renderInfoOpen, setRenderInfoOpen] = useState(false);

  const [dbOpen, setDbOpen] = useState(false);
  const [dbConfig, setDbConfig] = useState({ dbUrl: "", dbUsername: "", dbPassword: "" });

  const hydratedVercel = useRef(null);
  const hydratedRender = useRef(null);

  useEffect(() => {
    let active = true;

    const loadProject = async () => {
      if (contextProject) {
        setProject(current => ({ ...(current || {}), ...contextProject }));
      }

      setLoading(true);

      try {
        const result = unwrap(await projectApi.get(id));
        const value = result?.project || result;

        if (!value?.id) throw new Error("Project details could not be loaded.");
        if (!active) return;

        const merged = { ...(contextProject || {}), ...value };
        setProject(merged);

        if (merged.vercelErrorMessage) setVercelError(merged.vercelErrorMessage);
        if (merged.renderErrorMessage) setRenderError(merged.renderErrorMessage);

        setProjects(current => {
          const exists = current.some(item => String(item.id) === String(merged.id));
          return exists
            ? current.map(item => String(item.id) === String(merged.id) ? { ...item, ...merged } : item)
            : [...current, merged];
        });
      } catch (error) {
        if (active) {
          if (!contextProject) setProject(null);
          notify(errorOf(error));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    if (id) loadProject();

    return () => {
      active = false;
    };
  }, [id]);

  const updateProject = useCallback(updates => {
    setProject(current => current ? { ...current, ...updates } : current);
    setProjects(current =>
      current.map(item => String(item.id) === String(id) ? { ...item, ...updates } : item)
    );
  }, [id, setProjects]);

  const applyVercelResult = useCallback(result => {
    setVercelDeploy(result || null);

    const readyState = statusOf(result?.readyState);
    const deploymentId = result?.deploymentId || result?.id;
    const url = liveUrlOf(result?.deploymentUrl || result?.url || result?.alias);

    let vercelStatus = "DEPLOYING";
    if (readyState === "READY") vercelStatus = "DEPLOYED";
    if (["ERROR", "CANCELED", "CANCELLED"].includes(readyState)) vercelStatus = "FAILED";

    const errMsg = result?.errorMessage || result?.error?.message || "";

    updateProject({
      vercelStatus,
      ...(deploymentId ? { vercelDeploymentId: deploymentId } : {}),
      ...(result?.projectName ? { vercelProjectName: result.projectName } : {}),
      ...(url ? { liveUrl: url } : {}),
      vercelErrorMessage: errMsg || null
    });

    setVercelError(errMsg);
    return { vercelStatus, deploymentId };
  }, [updateProject]);

  const applyRenderResult = useCallback(result => {
    setRenderDeploy(result || null);

    const nextStatus = statusOf(result?.status) || "DEPLOYING";
    const errMsg = result?.errorMessage || "";

    updateProject({
      renderStatus: nextStatus,
      ...(result?.serviceId ? { renderServiceId: result.serviceId } : {}),
      ...(result?.serviceName ? { renderServiceName: result.serviceName } : {}),
      ...(result?.deploymentId ? { renderDeploymentId: result.deploymentId } : {}),
      ...(result?.deploymentUrl ? { renderLiveUrl: liveUrlOf(result.deploymentUrl) } : {}),
      ...(result?.branch ? { renderBranch: result.branch } : {}),
      ...(result?.commitSha ? { renderCommitSha: result.commitSha } : {}),
      ...(result?.deployedAt ? { renderDeployedAt: result.deployedAt } : {}),
      renderErrorMessage: errMsg || null
    });

    setRenderError(errMsg);
    return { renderStatus: nextStatus, deploymentId: result?.deploymentId };
  }, [updateProject]);

  useEffect(() => {
    const depId = project?.vercelDeploymentId || project?.deploymentId;
    if (!project?.id || !depId || vercelDeploy) return;

    const key = `${id}:${depId}`;
    if (hydratedVercel.current === key) return;
    hydratedVercel.current = key;

    let active = true;

    integrationApi.deploymentStatus(id, { deploymentId: depId })
      .then(res => {
        if (active) applyVercelResult(unwrap(res));
      })
      .catch(err => {
        if (active) setVercelError(errorOf(err));
      });

    return () => {
      active = false;
    };
  }, [id, project?.id, project?.vercelDeploymentId, project?.deploymentId, vercelDeploy, applyVercelResult]);

  useEffect(() => {
    const depId = project?.renderDeploymentId;
    if (!project?.id || !project?.renderServiceId || !depId || renderDeploy) return;

    const key = `${id}:${depId}`;
    if (hydratedRender.current === key) return;
    hydratedRender.current = key;

    let active = true;

    integrationApi.renderStatus(id, { deploymentId: depId })
      .then(res => {
        if (active) applyRenderResult(unwrap(res));
      })
      .catch(err => {
        if (active) setRenderError(errorOf(err));
      });

    return () => {
      active = false;
    };
  }, [id, project?.id, project?.renderServiceId, project?.renderDeploymentId, renderDeploy, applyRenderResult]);

  useEffect(() => {
    const depId = getVercelId(vercelDeploy, project);

    if (!project?.id || getVercelStatus(vercelDeploy, project) !== "DEPLOYING" || !depId) {
      return undefined;
    }

    let active = true;
    let timer = null;
    let inFlight = false;
    let attempts = 0;

    const tick = async () => {
      if (!active || inFlight) return;

      inFlight = true;
      attempts += 1;

      try {
        const result = unwrap(await integrationApi.deploymentStatus(id, { deploymentId: depId }));
        if (!active) return;

        const { vercelStatus: next } = applyVercelResult(result);
        if (next === "DEPLOYED" || next === "FAILED") return;
      } catch (err) {
        if (active && attempts >= 60) {
          setVercelError(errorOf(err, "Frontend status check timed out; click Refresh Status."));
        }
      } finally {
        inFlight = false;
      }

      if (active && attempts < 60) {
        timer = setTimeout(tick, 5000);
      }
    };

    timer = setTimeout(tick, 5000);

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [
    id,
    project?.id,
    project?.vercelStatus,
    project?.vercelDeploymentId,
    project?.deploymentId,
    vercelDeploy,
    applyVercelResult
  ]);

  useEffect(() => {
    const depId = renderDeploy?.deploymentId || project?.renderDeploymentId;

    if (
      !project?.id ||
      !project?.renderServiceId ||
      getRenderStatus(renderDeploy, project) !== "DEPLOYING" ||
      !depId
    ) {
      return undefined;
    }

    let active = true;
    let timer = null;
    let inFlight = false;
    let attempts = 0;

    const tick = async () => {
      if (!active || inFlight) return;

      inFlight = true;
      attempts += 1;

      let delayMs = 6000;

      try {
        const result = unwrap(await integrationApi.renderStatus(id, { deploymentId: depId }));
        if (!active) return;

        const { renderStatus: next } = applyRenderResult(result);
        if (next === "DEPLOYED" || next === "FAILED") return;
      } catch (err) {
        if (err?.response?.status === 429) delayMs = 12000;

        if (active && attempts >= 120) {
          setRenderError(errorOf(err, "Backend status check timed out; click Refresh Status."));
        }
      } finally {
        inFlight = false;
      }

      if (active && attempts < 120) {
        timer = setTimeout(tick, delayMs);
      }
    };

    timer = setTimeout(tick, 6000);

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [
    id,
    project?.id,
    project?.renderServiceId,
    project?.renderStatus,
    project?.renderDeploymentId,
    renderDeploy,
    applyRenderResult
  ]);

  const refreshVercel = useCallback(async () => {
    const depId = getVercelId(vercelDeploy, project);

    if (!depId) {
      const msg = "No Vercel deployment ID yet.";
      setVercelError(msg);
      setVercelInfoOpen(true);
      notify(msg);
      return;
    }

    setVercelWorking(true);
    setVercelError("");

    try {
      applyVercelResult(unwrap(await integrationApi.deploymentStatus(id, { deploymentId: depId })));
      notify("Frontend status refreshed.");
    } catch (error) {
      setVercelError(errorOf(error));
      setVercelInfoOpen(true);
      notify(errorOf(error));
    } finally {
      setVercelWorking(false);
    }
  }, [id, vercelDeploy, project, applyVercelResult, notify]);

  const refreshRender = useCallback(async () => {
    const depId = renderDeploy?.deploymentId || project?.renderDeploymentId;

    if (!depId) {
      const msg = "No Render deployment ID yet.";
      setRenderError(msg);
      setRenderInfoOpen(true);
      notify(msg);
      return;
    }

    setRenderWorking(true);
    setRenderError("");

    try {
      applyRenderResult(unwrap(await integrationApi.renderStatus(id, { deploymentId: depId })));
      notify("Backend status refreshed.");
    } catch (error) {
      setRenderError(errorOf(error));
      setRenderInfoOpen(true);
      notify(errorOf(error));
    } finally {
      setRenderWorking(false);
    }
  }, [id, renderDeploy, project, applyRenderResult, notify]);

  const fetchRenderHistory = useCallback(() => integrationApi.renderDeployments(id), [id]);
  const fetchRenderLogs = useCallback((_, logType) => integrationApi.renderLogs(id, logType), [id]);

  if (loading) {
    return (
      <div className="github-page vercel-page">
        <PageHeader title="Manage Deployment" description="Loading project details..." />
        <Loader2 className="github-spin" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="github-page vercel-page">
        <PageHeader title="Manage Deployment" description="Project not found." />
        <button
          type="button"
          className="github-button github-button-outline"
          onClick={() => navigate("/deployments")}
        >
          <ArrowLeft size={15} />
          Back to Deployment
        </button>
      </div>
    );
  }

  const vercelStatus = getVercelStatus(vercelDeploy, project);
  const vercelDepId = getVercelId(vercelDeploy, project);

  const vercelUrl = liveUrlOf(
    vercelDeploy?.deploymentUrl || vercelDeploy?.url || vercelDeploy?.alias ||
    project.liveUrl || project.vercelDeploymentUrl
  );

  const renderStatus = getRenderStatus(renderDeploy, project);
  const renderDepId = renderDeploy?.deploymentId || project?.renderDeploymentId || "";
  const renderUrl = liveUrlOf(renderDeploy?.deploymentUrl || project?.renderLiveUrl);
  const renderBranch = renderDeploy?.branch || project?.renderBranch || "";
  const renderCommit = renderDeploy?.commitSha || project?.renderCommitSha || "";
  const renderDeployedAt = renderDeploy?.deployedAt || project?.renderDeployedAt || "";

  return (
    <div className="github-page vercel-page">
      <div className="github-breadcrumb">
        <Link to="/deployments">Deployment</Link>
        <span>/</span>
        <b>Manage Deployment</b>
      </div>

      <PageHeader
        title="Manage Deployment"
        description={`Monitor ${project.name || "your project"} across Vercel (frontend) and Render (backend).`}
      />

      <ProjectNav project={project} current="deployment" />

      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button
          type="button"
          className="github-button github-button-outline"
          onClick={() => navigate("/deployments")}
        >
          <ArrowLeft size={15} />
          Back to Deployment
        </button>
      </div>

      <div className="deploy-split-grid">
        <DeploymentPanel
          eyebrow="FRONTEND · VERCEL"
          icon={Globe}
          title={project.name || "Frontend App"}
          subtitle="Static bundle deployed on Vercel."
          status={vercelStatus}
          working={vercelWorking}
          liveUrl={vercelUrl}
          liveButtonLabel="View Live Page"
          onRefresh={refreshVercel}
          infoOpen={vercelInfoOpen}
          onToggleInfo={() => setVercelInfoOpen(v => !v)}
          infoMessage={
            vercelError ||
            (vercelDepId
              ? "Frontend deployment details available. Click Refresh Status for updates."
              : "No Vercel deployment started yet.")
          }
          errorMessage={vercelError}
          hasAttempt={Boolean(vercelDepId) || ["DEPLOYING", "FAILED", "DEPLOYED"].includes(vercelStatus)}
          emptyMessage="No frontend deployment history is available yet."
          details={[
            { label: "Deployment status", value: vercelStatus.replaceAll("_", " ") },
            { label: "Deployment ID", value: vercelDepId },
            { label: "Vercel project", value: project.vercelProjectName || project.name },
            { label: "Live URL", value: vercelUrl }
          ]}
          historyProps={{
            projectId: project.id,
            title: "Frontend history",
            onRollback: isProjectOwner(project)
              ? async deploymentId => {
                  await integrationApi.vercelRollback(id, deploymentId);
                  await refreshVercel();
                }
              : null,
            refreshKey: `${vercelStatus}:${vercelDepId}`
          }}
        />

        <DeploymentPanel
          eyebrow="BACKEND · RENDER"
          icon={Server}
          title={project.renderServiceName || `${project.name || "Backend"} API`}
          subtitle="Backend web service deployed on Render."
          status={renderStatus}
          working={renderWorking}
          liveUrl={renderUrl}
          liveButtonLabel="View Backend"
          onRefresh={refreshRender}
          infoOpen={renderInfoOpen}
          onToggleInfo={() => setRenderInfoOpen(v => !v)}
          infoMessage={
            renderError ||
            (renderDepId
              ? "Backend deployment details available. Click Refresh Status for updates."
              : "No Render deployment started yet.")
          }
          errorMessage={renderError}
          hasAttempt={Boolean(renderDepId) || ["DEPLOYING", "FAILED", "DEPLOYED"].includes(renderStatus)}
          emptyMessage="No backend deployment history is available yet."
          extraContent={
            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="github-button github-button-outline"
                onClick={() => setDbOpen(v => !v)}
              >
                <Database size={14} />
                {dbOpen ? "Hide TiDB Cloud Env" : "TiDB Cloud Env (Optional)"}
              </button>

              {dbOpen && (
                <div className="deploy-tidb-form">
                  <input
                    type="text"
                    placeholder="DB_URL (jdbc:mysql://...tidbcloud.com:4000/db?sslMode=VERIFY_IDENTITY)"
                    value={dbConfig.dbUrl}
                    onChange={e => setDbConfig(c => ({ ...c, dbUrl: e.target.value }))}
                  />
                  <input
                    type="text"
                    placeholder="DB_USERNAME"
                    value={dbConfig.dbUsername}
                    onChange={e => setDbConfig(c => ({ ...c, dbUsername: e.target.value }))}
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="DB_PASSWORD"
                    value={dbConfig.dbPassword}
                    onChange={e => setDbConfig(c => ({ ...c, dbPassword: e.target.value }))}
                  />
                </div>
              )}
            </div>
          }
          details={[
            { label: "Deployment status", value: renderStatus.replaceAll("_", " ") },
            { label: "Live URL", value: renderUrl },
            { label: "Branch", value: renderBranch },
            {
              label: "Commit",
              value: renderCommit ? renderCommit.slice(0, 7) : "",
              title: renderCommit
            },
            { label: "Deployed time", value: formatTime(renderDeployedAt) },
            { label: "Deployment ID", value: renderDepId }
          ]}
          historyProps={{
            projectId: project.id,
            title: "Backend history",
            onRollback: isProjectOwner(project)
              ? async deployId => {
                  await integrationApi.renderRollback(id, deployId);
                  await refreshRender();
                }
              : null,
            refreshKey: `${renderStatus}:${renderDepId}`,
            fetchHistory: fetchRenderHistory,
            fetchLogs: fetchRenderLogs,
            showServiceLogs: Boolean(project.renderServiceId),
            logTypes: RENDER_LOG_TABS
          }}
        />
      </div>

      {isProjectOwner(project) && <EnvVarsPanel projectId={project.id} />}

      <div className="github-security-note">
        <ShieldCheck size={18} />
        <div>
          <b>Your deployment credentials are protected</b>
          <p>Vercel and Render tokens remain encrypted on the backend.</p>
        </div>
      </div>
    </div>
  );
}
