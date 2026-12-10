import React, { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
import { integrationApi } from "../services/api";
import { useApp } from "../context/AppContext";

const unwrap = response => response?.data?.data ?? response?.data ?? response;
const errorOf = (error, fallback) => error.response?.data?.message || fallback;

export default function EnvVarsPanel({ projectId }) {
  const { notify } = useApp();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState({}); // id -> plain value
  const [form, setForm] = useState({ key: "", value: "", target: "BACKEND" });
  const [showValue, setShowValue] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = unwrap(await integrationApi.envVars(projectId));
      setRows(Array.isArray(result) ? result : []);
    } catch (error) {
      notify(errorOf(error, "Unable to load environment variables."), "error");
    } finally {
      setLoading(false);
    }
  }, [projectId, notify]);

  useEffect(() => { load(); }, [load]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const result = unwrap(await integrationApi.saveEnvVar(projectId, form));
      setRows(Array.isArray(result) ? result : []);
      setRevealed({});
      setForm(current => ({ ...current, key: "", value: "" }));
      notify("Variable saved. It is applied on the next deploy.", "success");
    } catch (error) {
      notify(errorOf(error, "Unable to save the variable."), "error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleReveal(row) {
    if (revealed[row.id] !== undefined) {
      setRevealed(current => {
        const next = { ...current };
        delete next[row.id];
        return next;
      });
      return;
    }
    try {
      const result = unwrap(await integrationApi.revealEnvVar(projectId, row.id));
      setRevealed(current => ({ ...current, [row.id]: result?.value ?? "" }));
    } catch (error) {
      notify(errorOf(error, "Unable to reveal the value."), "error");
    }
  }

  async function remove(row) {
    if (!window.confirm(`Delete ${row.key}?`)) return;
    try {
      const result = unwrap(await integrationApi.deleteEnvVar(projectId, row.id));
      setRows(Array.isArray(result) ? result : []);
    } catch (error) {
      notify(errorOf(error, "Unable to delete the variable."), "error");
    }
  }

  return (
    <section className="github-account-card" style={{ marginTop: 18 }}>
      <div className="github-section-heading">
        <span className="github-eyebrow">ENVIRONMENT</span>
        <h2><KeyRound size={18} /> Environment variables</h2>
        <p style={{ color: "#777", fontSize: 13 }}>
          Stored encrypted. Frontend variables are sent to Vercel and backend variables to Render on the next deploy.
        </p>
      </div>

      <form onSubmit={save} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
        <input
          required
          placeholder="KEY"
          value={form.key}
          onChange={event => setForm(current => ({ ...current, key: event.target.value }))}
          style={{ flex: "1 1 160px" }}
        />
        <input
          required
          type={showValue ? "text" : "password"}
          autoComplete="new-password"
          placeholder="value"
          value={form.value}
          onChange={event => setForm(current => ({ ...current, value: event.target.value }))}
          style={{ flex: "2 1 220px" }}
        />
        <button type="button" className="button secondary small" onClick={() => setShowValue(value => !value)} title="Show or hide value">
          {showValue ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
        <select value={form.target} onChange={event => setForm(current => ({ ...current, target: event.target.value }))}>
          <option value="BACKEND">Backend (Render)</option>
          <option value="FRONTEND">Frontend (Vercel)</option>
        </select>
        <button className="button primary small" disabled={saving}>
          {saving ? <Loader2 size={14} className="spin" /> : <Plus size={14} />} Save
        </button>
      </form>

      <div style={{ marginTop: 14, overflowX: "auto" }}>
        {loading ? (
          <p><Loader2 size={14} className="spin" /> Loading…</p>
        ) : rows.length === 0 ? (
          <p style={{ color: "#777" }}>No variables yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "#8b85a0" }}>
                <th>Key</th><th>Value</th><th>Target</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.id}>
                  <td><code>{row.key}</code></td>
                  <td><code>{revealed[row.id] !== undefined ? revealed[row.id] : row.value}</code></td>
                  <td>{row.target === "FRONTEND" ? "Frontend" : "Backend"}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <button type="button" className="ws-icon-button" onClick={() => toggleReveal(row)} title="Show or hide value">
                      {revealed[row.id] !== undefined ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button type="button" className="ws-icon-button" onClick={() => remove(row)} title="Delete">
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}