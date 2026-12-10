import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FlaskConical, Loader2, Play, X } from "lucide-react";
import { projectApi } from "../services/api";
import { useApp } from "../context/AppContext";

const unwrap = response => response?.data?.data ?? response?.data ?? response;

export default function TestStatus({ projectId, canRun = false }) {
  const { notify } = useApp();
  const [run, setRun] = useState(undefined); // undefined = loading, null = never run
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setRun(unwrap(await projectApi.latestTests(projectId)) || null);
    } catch {
      setRun(null);
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  async function runTests() {
    setRunning(true);
    try {
      await projectApi.runTests(projectId);
      await load();
      notify("Test run finished.", "success");
    } catch (error) {
      notify(error.response?.data?.message || "Unable to run tests.", "error");
    } finally {
      setRunning(false);
    }
  }

  const failed = run && run.failedTests > 0;
  const color = !run ? "#8b85a0" : failed ? "#c0392b" : "#26945a";

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <button
        type="button"
        className="button secondary small"
        onClick={() => run && setOpen(true)}
        disabled={!run}
        title={run ? "View the last test run" : "No test runs yet"}
        style={{ color }}
      >
        <FlaskConical size={14} />{" "}
        {run === undefined
          ? "Tests…"
          : run
            ? `Tests: ${run.passedTests}/${run.totalTests} passed`
            : "Tests: not run yet"}
      </button>

      {canRun && (
        <button type="button" className="button primary small" onClick={runTests} disabled={running}>
          {running ? <Loader2 size={14} className="spin" /> : <Play size={14} />} {running ? "Running…" : "Run tests"}
        </button>
      )}

      {open && run && createPortal(
        <div className="ca-modal-overlay" onMouseDown={event => event.target === event.currentTarget && setOpen(false)}>
          <section className="ca-modal" role="dialog" aria-modal="true" aria-label="Test results">
            <button className="ca-modal-close" onClick={() => setOpen(false)} aria-label="Close"><X size={17} /></button>
            <h2><FlaskConical size={18} /> Test results</h2>
            <p>
              {run.passedTests}/{run.totalTests} passed · {run.failedTests} failed · {run.status}
              {run.createdAt ? ` · ${new Date(run.createdAt).toLocaleString()}` : ""}
            </p>
            <pre style={{ maxHeight: 360, overflow: "auto", whiteSpace: "pre-wrap", fontSize: 12 }}>
              {run.executionLog || "No log output."}
            </pre>
            <div className="ca-modal-actions">
              <button className="button secondary" onClick={() => setOpen(false)}>Close</button>
            </div>
          </section>
        </div>,
        document.body
      )}
    </span>
  );
}