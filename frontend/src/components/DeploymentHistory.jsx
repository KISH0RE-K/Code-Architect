import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { History, RefreshCw, ExternalLink, ScrollText, X, Loader2, GitCommitHorizontal } from "lucide-react";
import { integrationApi } from "../services/api";

const unwrap = response => response?.data?.data ?? response?.data ?? response;
const STATE_CLASS = { READY: "ok", ERROR: "fail", CANCELED: "fail", BUILDING: "run", QUEUED: "run", INITIALIZING: "run" };

const when = value => {
  const date = new Date(typeof value === "number" ? value : Date.parse(value));
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

export default function DeploymentHistory({ projectId, refreshKey }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [logs, setLogs] = useState(null); // { id, lines, loading, error }

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = unwrap(await integrationApi.vercelDeployments(projectId));
      setRows(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load deployment history.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const openLogs = async id => {
    setLogs({ id, lines: [], loading: true });
    try {
      const result = unwrap(await integrationApi.vercelLogs(projectId, id));
      setLogs({ id, lines: Array.isArray(result) ? result : [], loading: false });
    } catch (err) {
      setLogs({ id, lines: [], loading: false, error: err.response?.data?.message || "Unable to load build logs." });
    }
  };

  return (
    <section className="deploy-history panel">
      <div className="deploy-history-head">
        <h3><History size={17} /> Deployment history</h3>
        <button type="button" className="ws-icon-button" onClick={load} disabled={loading} title="Refresh">
          <RefreshCw size={14} className={loading ? "spin" : ""} />
        </button>
      </div>

      {error ? <p className="deploy-history-empty">{error}</p>
        : loading && rows.length === 0 ? <p className="deploy-history-empty"><Loader2 size={14} className="spin" /> Loading…</p>
        : rows.length === 0 ? <p className="deploy-history-empty">No deployments yet.</p>
        : (
          <div className="deploy-history-table" role="table">
            {rows.map(row => {
              const state = String(row.state || "").toUpperCase();
              return (
                <div className="deploy-row" role="row" key={row.id}>
                  <span className={`deploy-state ${STATE_CLASS[state] || ""}`}>{state || "UNKNOWN"}</span>
                  <div className="deploy-meta">
                    <b title={row.commitMessage || ""}>{row.commitMessage || row.id}</b>
                    <small>
                      {when(row.createdAt)} · {row.target === "production" ? "Production" : "Preview"}
                      {row.commitRef && <> · <GitCommitHorizontal size={11} /> {row.commitRef}{row.commitSha ? `@${String(row.commitSha).slice(0, 7)}` : ""}</>}
                    </small>
                  </div>
                  <button type="button" className="ws-action-button" onClick={() => openLogs(row.id)}><ScrollText size={13} /> Logs</button>
                  {row.url && state === "READY" && (
                    <a className="ws-action-button" href={row.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> Open</a>
                  )}
                </div>
              );
            })}
          </div>
        )}

      {logs && createPortal(
        <div className="ca-modal-overlay" onMouseDown={event => event.target === event.currentTarget && setLogs(null)}>
          <section className="ca-modal deploy-logs-modal" role="dialog" aria-modal="true" aria-labelledby="deploy-logs-title">
            <button type="button" className="ca-modal-close" onClick={() => setLogs(null)} aria-label="Close"><X size={17} /></button>
            <h2 id="deploy-logs-title"><ScrollText size={18} /> Build logs</h2>
            <small className="muted">{logs.id}</small>
            <pre className="deploy-logs">
              {logs.loading ? "Loading logs…"
                : logs.error ? logs.error
                : logs.lines.length === 0 ? "No log output for this deployment."
                : logs.lines.map((line, i) => (
                  <span key={i} className={/error|failed|err!/i.test(line.text) ? "err" : ""}>{line.text}{"\n"}</span>
                ))}
            </pre>
          </section>
        </div>,
        document.body
      )}
    </section>
  );
}
