import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, KeyRound, Gauge, Eye, EyeOff, Loader2, ArrowRight } from "lucide-react";
import { useApp } from "../context/AppContext";
import { credentialApi, profileApi } from "../services/api";

export const LIMIT_INFO = {
  ERR_AI_QUOTA: {
    title: "AI API limit reached",
    field: "gemini",
    label: "Gemini API key",
    help: "Your Gemini quota or rate limit is exhausted. Enter a different Gemini API key to continue right away.",
    notice: "AI requests are paused: your Gemini API quota was reached."
  },
  ERR_AI_KEY: {
    title: "Gemini API key required",
    field: "gemini",
    label: "Gemini API key",
    help: "The Gemini API key is missing or was rejected. Enter a valid key to continue.",
    notice: "AI requests are paused: a valid Gemini API key is required."
  },
  ERR_AI_TOKEN_LIMIT: {
    title: "AI token limit reached",
    field: "tokens",
    label: "AI output token limit",
    help: "The AI response was cut off at its output token limit. Raise the limit (2,048–65,536) and the request will be retried.",
    notice: "AI output was cut off: the AI output token limit is too low."
  }
};

const TOKEN_MIN = 2048;
const TOKEN_MAX = 65536;

export default function AiLimitDialog() {
  const { aiLimit, settleAiLimit, clearLimitNotice, notify } = useApp();
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setValue(aiLimit?.code === "ERR_AI_TOKEN_LIMIT" ? "32768" : "");
    setError("");
    setShow(false);
  }, [aiLimit]);

  if (!aiLimit) return null;

  const info = LIMIT_INFO[aiLimit.code];
  const isTokens = info.field === "tokens";

  async function save(event) {
    event.preventDefault();
    setError("");

    if (isTokens) {
      const number = Number(value);
      if (!Number.isInteger(number) || number < TOKEN_MIN || number > TOKEN_MAX) {
        setError(`Enter a whole number between ${TOKEN_MIN.toLocaleString()} and ${TOKEN_MAX.toLocaleString()}.`);
        return;
      }
    } else if (value.trim().length < 20) {
      setError("That does not look like a Gemini API key.");
      return;
    }

    setSaving(true);
    try {
      if (isTokens) await profileApi.update({ aiMaxOutputTokens: Number(value) });
      else await credentialApi.save({ geminiKey: value.trim() });

      clearLimitNotice();
      notify(`${info.label} saved. Retrying your request…`, "success");
      settleAiLimit(true);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="ca-modal-overlay" role="presentation">
      <form className="ca-modal" role="alertdialog" aria-modal="true" aria-labelledby="ai-limit-title" onSubmit={save}>
        <div className="ca-modal-icon warning"><AlertTriangle size={24} /></div>
        <h2 id="ai-limit-title">{info.title}</h2>
        <p>{info.help}</p>
        {aiLimit.message && <p className="ca-modal-detail">{aiLimit.message}</p>}

        <label className="ca-field">
          <span>{info.label}</span>
          <div className="ca-input-wrap">
            {isTokens ? <Gauge size={16} /> : <KeyRound size={16} />}
            <input
              autoFocus
              type={isTokens ? "number" : show ? "text" : "password"}
              min={isTokens ? TOKEN_MIN : undefined}
              max={isTokens ? TOKEN_MAX : undefined}
              step={isTokens ? 1024 : undefined}
              value={value}
              onChange={event => setValue(event.target.value)}
              placeholder={isTokens ? "e.g. 32768" : "Paste your Gemini API key"}
              autoComplete="off"
            />
            {!isTokens && (
              <button type="button" className="ca-input-icon" onClick={() => setShow(v => !v)} aria-label={show ? "Hide key" : "Show key"}>
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            )}
          </div>
          {error && <small className="ca-field-error">{error}</small>}
          {!isTokens && <small>Stored encrypted. Get a key at aistudio.google.com/apikey.</small>}
        </label>

        <div className="ca-modal-actions">
          <button type="button" className="button secondary" onClick={() => settleAiLimit(false)} disabled={saving}>
            Skip for now
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? <Loader2 size={14} className="spin" /> : <ArrowRight size={14} />}
            {saving ? "Saving…" : "Save & continue"}
          </button>
        </div>
      </form>
    </div>
  );
}

// Non-closable banner shown after the user skipped the dialog.
export function LimitNotice() {
  const { limitNotice } = useApp();
  const navigate = useNavigate();
  if (!limitNotice) return null;
  const info = LIMIT_INFO[limitNotice.code];
  if (!info) return null;

  return (
    <div className="limit-notice" role="alert">
      <AlertTriangle size={16} />
      <span>{info.notice}</span>
      <button type="button" onClick={() => navigate(`/settings?highlight=${info.field}`)}>
        Update {info.field === "tokens" ? "token limit" : "API key"} <ArrowRight size={13} />
      </button>
    </div>
  );
}
