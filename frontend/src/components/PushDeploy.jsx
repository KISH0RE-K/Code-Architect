import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  Github, Triangle, Loader2, CheckCircle2, XCircle, Circle, ExternalLink,
  GitBranch, AlertTriangle, X
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { credentialApi, integrationApi, projectApi } from "../services/api";

const unwrap = response => response?.data?.data ?? response?.data ?? response;
const errorOf = error =>
  error?.response?.data?.message || error?.response?.data?.error || error?.message || "Something went wrong.";
const liveUrlOf = value => (!value ? "" : /^https?:\/\//i.test(value) ? value : `https://${value}`);
const state = value => String(value || "").trim().toUpperCase();

const POLL_MS = 5000;
const POLL_LIMIT = 72; // ~6 minutes

const STEPS = [
  ["push", "Push to GitHub"],
  ["deploy", "Start Vercel deployment"],
  ["build", "Build & go live"]
];

/** Icon pair used by the Push & Deploy button. */
export function GitVercelIcon({ size = 15 }) {
  return (
    <span className="git-vercel-icon" aria-hidden="true">
      <Github size={size} />
      <Triangle size={size - 3} />
    </span>
  );
}

/**
 * One-click "push to the default branch, then deploy that branch to Vercel".
 * Vercel builds from the GitHub default branch, so both always use the same branch.
 */
export default function PushDeployButton({ project, className = "button primary", label = "Push & Deploy" }) {
  const { setProjects, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [credentials, setCredentials] = useState({ github: true, vercel: true });
  const [defaultBranch, setDefaultBranch] = useState("");
  const [production, setProduction] = useState(true);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState({});
  const [error, setError] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const cancelled = useRef(false);

  useEffect(() => () => { cancelled.current = true; }, []);

  const hasRepo = Boolean(project?.githubUrl);

  const mergeProject = fields =>
    setProjects(current =>
      current.map(item => (String(item.id) === String(project.id) ? { ...item, ...fields } : item))
    );

  async function openDialog() {
    setOpen(true);
    setSteps({});
    setError("");
    setLiveUrl("");
    setChecking(true);
    try {
      const [status, branches] = await Promise.all([
        credentialApi.status(),
        hasRepo ? integrationApi.githubBranches(project.id).then(unwrap).catch(() => []) : Promise.resolve([])
      ]);
      setCredentials({ github: Boolean(status?.github), vercel: Boolean(status?.vercel) });
      const list = Array.isArray(branches) ? branches : branches?.branches || [];
      setDefaultBranch(list.find(branch => branch.defaultBranch)?.name || (hasRepo ? "" : "main"));
    } catch {
      // Credential check failing should not block; the API calls report real errors.
    } finally {
      setChecking(false);
    }
  }

  const close = () => { if (!running) setOpen(false); };
  const mark = (key, value) => setSteps(current => ({ ...current, [key]: value }));

  async function run() {
    setRunning(true);
    setError("");
    setLiveUrl("");
    setSteps({ push: "running" });
    let current = "push";

    try {
      // 1. Push to the repository's default branch (creates the repo on first push).
      const pushed = unwrap(await integrationApi.githubPush(project.id, {
        privateRepository: true,
        commitMessage: "Push & Deploy from Code Architect"
      }));
      const githubUrl = pushed?.repositoryUrl || pushed?.githubUrl || project.githubUrl;
      mergeProject({ githubUrl, githubStatus: "PUSHED", status: "PUSHED" });
      if (pushed?.branch) setDefaultBranch(pushed.branch);
      mark("push", "done");

      // 2. Start the Vercel deployment from that branch.
      current = "deploy";
      mark("deploy", "running");
      let deployment = unwrap(await integrationApi.deploy(project.id, { production }));
      const deploymentId = deployment?.deploymentId || deployment?.id;
      mark("deploy", "done");
      mergeProject({ vercelStatus: "DEPLOYING", ...(deploymentId ? { vercelDeploymentId: deploymentId } : {}) });

      // 3. Poll until Vercel reports a final state.
      current = "build";
      mark("build", "running");
      for (let attempt = 0; attempt < POLL_LIMIT; attempt++) {
        const ready = state(deployment?.readyState || deployment?.status);
        if (ready === "READY") break;
        if (["ERROR", "CANCELED", "CANCELLED", "FAILED"].includes(ready)) {
          throw new Error(deployment?.errorMessage || `Vercel deployment ${ready.toLowerCase()}.`);
        }
        if (!deploymentId) throw new Error("Vercel accepted the request but returned no deployment ID.");
        await new Promise(resolve => setTimeout(resolve, POLL_MS));
        if (cancelled.current) return;
        deployment = unwrap(await integrationApi.deploymentStatus(project.id, { deploymentId }));
      }
      if (state(deployment?.readyState || deployment?.status) !== "READY") {
        throw new Error("Deployment is still building. Check Manage Deployment for the final status.");
      }

      const url = liveUrlOf(deployment?.deploymentUrl || deployment?.url || deployment?.alias);
      mark("build", "done");
      setLiveUrl(url);
      mergeProject({ vercelStatus: "DEPLOYED", status: "DEPLOYED", ...(url ? { liveUrl: url } : {}) });
      notify("Pushed to GitHub and deployed to Vercel.", "success");
    } catch (err) {
      const message = errorOf(err);
      mark(current, "failed");
      setError(message);
      if (current !== "push") mergeProject({ vercelStatus: "FAILED" });
      notify(message, "error");
    } finally {
      // Server is the source of truth for URLs/status after either outcome.
      projectApi.get(project.id).then(response => {
        const fresh = unwrap(response);
        if (fresh?.id && !cancelled.current) mergeProject(fresh);
      }).catch(() => {});
      if (!cancelled.current) setRunning(false);
    }
  }

  const missing = [!credentials.github && "GitHub", !credentials.vercel && "Vercel"].filter(Boolean);
  const finished = steps.build === "done";

  return (
    <>
      <button type="button" className={`${className} push-deploy-button`} onClick={openDialog} disabled={!project}>
        <GitVercelIcon />
        {label}
      </button>

      {/* Portal: ancestors with transforms/overflow must not clip the fixed overlay. */}
      {open && createPortal(
        <div className="ca-modal-overlay" onMouseDown={event => event.target === event.currentTarget && close()}>
          <section className="ca-modal push-deploy-modal" role="dialog" aria-modal="true" aria-labelledby="push-deploy-title">
            <button type="button" className="ca-modal-close" onClick={close} disabled={running} aria-label="Close">
              <X size={17} />
            </button>
            <div className="ca-modal-icon"><GitVercelIcon size={20} /></div>
            <h2 id="push-deploy-title">Push & Deploy</h2>
            <p>
              Push the latest files of <b>{project.name}</b> to GitHub and deploy them to Vercel in one step.
            </p>

            <div className="push-deploy-branch">
              <GitBranch size={15} />
              {checking ? (
                <span>Checking repository…</span>
              ) : (
                <span>
                  Target branch: <b>{defaultBranch || "repository default"}</b>
                  {!hasRepo && " · a private repository will be created"}
                </span>
              )}
              {hasRepo && (
                <Link to={`/github/manage/${project.id}`} onClick={close}>Change default</Link>
              )}
            </div>

            {!checking && missing.length > 0 && (
              <div className="push-deploy-warning">
                <AlertTriangle size={15} />
                <span>{missing.join(" and ")} {missing.length > 1 ? "tokens are" : "token is"} not configured.</span>
                <Link to={`/settings?highlight=${missing[0].toLowerCase()}`} onClick={close}>Configure</Link>
              </div>
            )}

            <ul className="push-deploy-steps">
              {STEPS.map(([key, text]) => {
                const status = steps[key];
                return (
                  <li key={key} className={status || "pending"}>
                    {status === "running" ? <Loader2 size={16} className="spin" />
                      : status === "done" ? <CheckCircle2 size={16} />
                      : status === "failed" ? <XCircle size={16} />
                      : <Circle size={16} />}
                    {text}
                  </li>
                );
              })}
            </ul>

            {error && <p className="ca-modal-detail error">{error}</p>}

            {!running && !finished && (
              <label className="po-checkbox">
                <input type="checkbox" checked={production} onChange={event => setProduction(event.target.checked)} />
                Production deployment
              </label>
            )}

            <div className="ca-modal-actions">
              {finished ? (
                <>
                  <button type="button" className="button secondary" onClick={close}>Close</button>
                  {liveUrl && (
                    <a className="button primary" href={liveUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={14} /> Open live site
                    </a>
                  )}
                </>
              ) : (
                <>
                  <button type="button" className="button secondary" onClick={close} disabled={running}>Cancel</button>
                  <button
                    type="button"
                    className="button primary"
                    onClick={run}
                    disabled={running || checking || missing.length > 0}
                  >
                    {running ? <Loader2 size={14} className="spin" /> : <GitVercelIcon size={14} />}
                    {running ? "Working…" : error ? "Retry" : "Push & Deploy"}
                  </button>
                </>
              )}
            </div>
          </section>
        </div>,
        document.body
      )}
    </>
  );
}
