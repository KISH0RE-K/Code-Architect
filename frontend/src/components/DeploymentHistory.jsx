import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  History,
  RefreshCw,
  ExternalLink,
  ScrollText,
  X,
  Loader2,
    GitCommitHorizontal,
  RotateCcw
} from "lucide-react";
import { integrationApi } from "../services/api";

const unwrap = response => response?.data?.data ?? response?.data ?? response;

const STATE_CLASS = {
  READY: "ok",
  LIVE: "ok",
  ERROR: "fail",
  CANCELED: "fail",
  CANCELLED: "fail",
  BUILD_FAILED: "fail",
  PRE_DEPLOY_FAILED: "fail",
  UPDATE_FAILED: "fail",
  DEACTIVATED: "fail",
  BUILDING: "run",
  QUEUED: "run",
  INITIALIZING: "run",
  CREATED: "run",
  BUILD_IN_PROGRESS: "run",
  PRE_DEPLOY_IN_PROGRESS: "run",
  UPDATE_IN_PROGRESS: "run"
};

const when = value => {
  if (!value) return "—";
  const date = new Date(typeof value === "number" ? value : Date.parse(value));
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

export default function DeploymentHistory({
  projectId,
  refreshKey,
  title = "Deployment history",
  fetchHistory,
  fetchLogs,
  showServiceLogs = false,
    logTypes = null,
  onRollback = null
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [logs, setLogs] = useState(null); // { id, logType, lines, loading, error }
  const [rollingBack, setRollingBack] = useState(null);

  const rollback = async row => {
    if (!window.confirm(`Roll back production to this deployment?\n\n${row.commitMessage || row.id}`)) return;
    setRollingBack(row.id);
    try {
      await onRollback(row.id);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Rollback failed.");
    } finally {
      setRollingBack(null);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = fetchHistory
        ? await fetchHistory(projectId)
        : await integrationApi.vercelDeployments(projectId);
      const result = unwrap(response);
      setRows(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load deployment history.");
    } finally {
      setLoading(false);
    }
  }, [projectId, fetchHistory]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const openLogs = async (id, logType = "all") => {
    setLogs({ id, logType, lines: [], loading: true });
    try {
      const response = fetchLogs
        ? await fetchLogs(id, logType)
        : await integrationApi.vercelLogs(projectId, id);
      const result = unwrap(response);
      setLogs({
        id,
        logType,
        lines: Array.isArray(result) ? result : [],
        loading: false
      });
    } catch (err) {
      setLogs({
        id,
        logType,
        lines: [],
        loading: false,
        error: err.response?.data?.message || "Unable to load deployment logs."
      });
    }
  };

  return (
    <section className="deploy-history panel">
      <div className="deploy-history-head">
        <h3><History size={17} /> {title}</h3>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {showServiceLogs && (
            <button
              type="button"
              className="ws-action-button"
              onClick={() => openLogs("service", "all")}
              title="View all build & app logs"
            >
              <ScrollText size={13} /> All Logs
            </button>
          )}
          <button
            type="button"
            className="ws-icon-button"
            onClick={load}
            disabled={loading}
            title="Refresh"
          >
            <RefreshCw size={14} className={loading ? "spin" : ""} />
          </button>
        </div>
      </div>

      {error ? (
        <p className="deploy-history-empty">{error}</p>
      ) : loading && rows.length === 0 ? (
        <p className="deploy-history-empty"><Loader2 size={14} className="spin" /> Loading…</p>
      ) : rows.length === 0 ? (
        <p className="deploy-history-empty">No deployments yet.</p>
      ) : (
        <div className="deploy-history-table" role="table">
          {rows.map((row, index) => {
            const state = String(row.state || "").toUpperCase();
            return (
              <div className="deploy-row" role="row" key={row.id}>
                <span className={`deploy-state ${STATE_CLASS[state] || ""}`}>
                  {state.replaceAll("_", " ") || "UNKNOWN"}
                </span>
                <div className="deploy-meta">
                  <b title={row.commitMessage || ""}>{row.commitMessage || row.id}</b>
                  <small>
                    {when(row.createdAt)} · {row.target === "production" ? "Production" : "Preview"}
                    {row.commitRef && (
                      <>
                        {" · "}
                        <GitCommitHorizontal size={11} /> {row.commitRef}
                        {row.commitSha ? `@${String(row.commitSha).slice(0, 7)}` : ""}
                      </>
                    )}
                  </small>
                </div>
                <button
                  type="button"
                  className="ws-action-button"
                  onClick={() => openLogs(row.id, "all")}
                >
                  <ScrollText size={13} /> Logs
                </button>
                {onRollback
                  && (state === "READY" || state === "LIVE")
                  && index > rows.findIndex(item => ["READY", "LIVE"].includes(String(item.state || "").toUpperCase()))
                  && (
                  <button
                    type="button"
                    className="ws-action-button"
                    disabled={rollingBack !== null}
                    onClick={() => rollback(row)}
                  >
                    {rollingBack === row.id ? <Loader2 size={13} className="spin" /> : <RotateCcw size={13} />} Roll back to this
                  </button>
                )}
                {row.url && (state === "READY" || state === "LIVE") && (
                  <a
                    className="ws-action-button"
                    href={row.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={13} /> Open
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}

      {logs && createPortal(
        <div
          className="ca-modal-overlay"
          onMouseDown={event => event.target === event.currentTarget && setLogs(null)}
        >
          <section
            className="ca-modal deploy-logs-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="deploy-logs-title"
          >
            <button
              type="button"
              className="ca-modal-close"
              onClick={() => setLogs(null)}
              aria-label="Close"
            >
              <X size={17} />
            </button>
            <h2 id="deploy-logs-title"><ScrollText size={18} /> Deployment logs</h2>
            <small className="muted">{logs.id}</small>

            {Array.isArray(logTypes) && logTypes.length > 0 && (
              <div className="deploy-log-tabs">
                {logTypes.map(tab => (
                  <button
                    key={tab.value}
                    type="button"
                    className={`ws-action-button ${logs.logType === tab.value ? "active" : ""}`}
                    onClick={() => openLogs(logs.id, tab.value)}
                    disabled={logs.loading}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            <pre className="deploy-logs">
              {logs.loading
                ? "Loading logs…"
                : logs.error
                  ? logs.error
                  : logs.lines.length === 0
                    ? "No log output yet for this deployment."
                    : logs.lines.map((line, i) => {
                        const prefix = line.type && logTypes ? `[${line.type}] ` : "";
                        return (
                          <span
                            key={i}
                            className={/error|failed|exception|err!/i.test(line.text) ? "err" : ""}
                          >
                            {prefix}{line.text}{"\n"}
                          </span>
                        );
                      })}
            </pre>
          </section>
        </div>,
        document.body
      )}
    </section>
  );
}