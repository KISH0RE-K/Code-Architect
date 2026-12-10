import React, { useEffect, useState } from "react";
import { ShieldCheck, KeyRound, Copy, Download, Bell, Slack, Activity, Loader2, Github, Check } from "lucide-react";
import { useApp } from "../context/AppContext";
import { profileApi } from "../services/api";

const errorOf = (error, fallback) => error.response?.data?.message || fallback;

// ---------------------------------------------------------------- 2FA
export function TwoFactorSettings({ enabled: initiallyEnabled }) {
  const { notify } = useApp();
  const [enabled, setEnabled] = useState(Boolean(initiallyEnabled));
  const [setup, setSetup] = useState(null);      // { secret, otpauthUri }
  const [codes, setCodes] = useState(null);      // recovery codes, shown once
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => setEnabled(Boolean(initiallyEnabled)), [initiallyEnabled]);

  async function start() {
    setBusy(true);
    try { setSetup(await profileApi.setupTwoFactor()); setCode(""); }
    catch (error) { notify(errorOf(error, "Unable to start two-factor setup."), "error"); }
    finally { setBusy(false); }
  }

  async function confirm(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await profileApi.enableTwoFactor(code.trim());
      setCodes(result?.recoveryCodes || []);
      setSetup(null);
      setEnabled(true);
      notify("Two-factor authentication enabled.", "success");
    } catch (error) {
      notify(errorOf(error, "That code is not valid."), "error");
    } finally {
      setBusy(false);
    }
  }

  async function disable(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await profileApi.disableTwoFactor({ password, code: code.trim() });
      setEnabled(false);
      setPassword("");
      setCode("");
      notify("Two-factor authentication disabled.", "success");
    } catch (error) {
      notify(errorOf(error, "Unable to disable two-factor authentication."), "error");
    } finally {
      setBusy(false);
    }
  }

  const copyCodes = async () => {
    try { await navigator.clipboard.writeText(codes.join("\n")); notify("Recovery codes copied.", "success"); }
    catch { notify("Clipboard access is unavailable.", "error"); }
  };
  const downloadCodes = () => {
    const url = URL.createObjectURL(new Blob([`Code Architect recovery codes\n\n${codes.join("\n")}\n`], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url; a.download = "code-architect-recovery-codes.txt"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="account-card extras-card" id="settings-2fa">
      <div className="extras-head">
        <ShieldCheck size={19} />
        <div>
          <h3>Two-factor authentication</h3>
          <p>Require a code from an authenticator app (Google Authenticator, 1Password, Authy) when you sign in.</p>
        </div>
        <span className={enabled ? "connection-status connected" : "connection-status"}><i />{enabled ? "Enabled" : "Off"}</span>
      </div>

      {codes && (
        <div className="recovery-codes">
          <b>Save your recovery codes</b>
          <p>Each code works once if you lose your device. They won't be shown again.</p>
          <div className="recovery-grid">{codes.map(item => <code key={item}>{item}</code>)}</div>
          <div className="account-actions">
            <button type="button" className="button secondary" onClick={copyCodes}><Copy size={14} /> Copy</button>
            <button type="button" className="button secondary" onClick={downloadCodes}><Download size={14} /> Download</button>
            <button type="button" className="button primary" onClick={() => setCodes(null)}><Check size={14} /> I saved them</button>
          </div>
        </div>
      )}

      {!enabled && !setup && !codes && (
        <div className="account-actions">
          <button type="button" className="button primary" onClick={start} disabled={busy}>
            {busy ? <Loader2 size={14} className="spin" /> : <KeyRound size={14} />} Set up two-factor
          </button>
        </div>
      )}

      {setup && (
        <form className="twofa-setup" onSubmit={confirm}>
          <ol>
            <li>In your authenticator app, add an account and enter this key (or <a href={setup.otpauthUri}>open it in the app</a> on this device):
              <code className="twofa-secret">{setup.secret.match(/.{1,4}/g).join(" ")}</code>
            </li>
            <li>Enter the 6-digit code the app shows:</li>
          </ol>
          <div className="ai-token-row">
            <div className="credential-input-wrap">
              <KeyRound size={16} />
              <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={event => setCode(event.target.value)} placeholder="123456" />
            </div>
            <button className="button primary" disabled={busy || code.trim().length < 6}>{busy ? "Verifying…" : "Enable"}</button>
            <button type="button" className="button secondary" onClick={() => setSetup(null)} disabled={busy}>Cancel</button>
          </div>
        </form>
      )}

      {enabled && !codes && (
        <form className="twofa-disable" onSubmit={disable}>
          <div className="credential-input-wrap">
            <KeyRound size={16} />
            <input type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Current password" autoComplete="current-password" required />
          </div>
          <div className="credential-input-wrap">
            <ShieldCheck size={16} />
            <input value={code} onChange={event => setCode(event.target.value)} placeholder="Authenticator or recovery code" required />
          </div>
          <button className="button secondary" disabled={busy}>{busy ? "Disabling…" : "Disable two-factor"}</button>
        </form>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Alerts
export function AlertSettings({ emailEnabled, slackConfigured }) {
  const { notify } = useApp();
  const [email, setEmail] = useState(emailEnabled !== false);
  const [slack, setSlack] = useState(Boolean(slackConfigured));
  const [webhook, setWebhook] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { setEmail(emailEnabled !== false); setSlack(Boolean(slackConfigured)); }, [emailEnabled, slackConfigured]);

  async function save(changes, message) {
    setSaving(true);
    try {
      const result = await profileApi.update(changes);
      setEmail(result?.deployEmailAlerts !== false);
      setSlack(Boolean(result?.slackConfigured));
      setWebhook("");
      notify(message, "success");
    } catch (error) {
      notify(errorOf(error, "Unable to save alert settings."), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="account-card extras-card" id="settings-alerts">
      <div className="extras-head">
        <Bell size={19} />
        <div>
          <h3>Deployment alerts</h3>
          <p>Get notified when a Vercel deployment goes live or fails.</p>
        </div>
      </div>
      <label className="alert-toggle">
        <input type="checkbox" checked={email} disabled={saving}
          onChange={event => save({ deployEmailAlerts: event.target.checked }, event.target.checked ? "Email alerts on." : "Email alerts off.")} />
        <span><b>Email</b><small>Send an email to your account address.</small></span>
      </label>
      <form className="alert-slack" onSubmit={event => { event.preventDefault(); save({ slackWebhookUrl: webhook.trim() }, "Slack alerts connected."); }}>
        <div className="extras-subhead"><Slack size={15} /><b>Slack</b>{slack && <span className="connection-status connected"><i />Connected</span>}</div>
        <div className="ai-token-row">
          <div className="credential-input-wrap">
            <Slack size={16} />
            <input type="url" value={webhook} onChange={event => setWebhook(event.target.value)} placeholder={slack ? "Replace webhook URL" : "https://hooks.slack.com/services/…"} />
          </div>
          <button className="button primary" disabled={saving || !webhook.trim()}>Save</button>
          {slack && <button type="button" className="button secondary" disabled={saving} onClick={() => save({ slackWebhookUrl: "" }, "Slack alerts disconnected.")}>Disconnect</button>}
        </div>
        <p className="account-help">Create an Incoming Webhook in your Slack workspace and paste its URL. It is stored encrypted.</p>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------- AI usage
export function AiUsageCard() {
  const [usage, setUsage] = useState(null);

  useEffect(() => {
    const refreshUsage = () => {
      profileApi.aiUsage()
        .then(setUsage)
        .catch(() => setUsage(false));
    };

    refreshUsage();
    window.addEventListener("codearchitect:ai-usage-refresh", refreshUsage);
    return () => window.removeEventListener("codearchitect:ai-usage-refresh", refreshUsage);
  }, []);
  if (usage === false) return null;

  const history = usage?.history || [];
  const peak = Math.max(1, ...history.map(day => day.requests));
  const limit = usage?.dailyLimit;
  const percent = limit ? Math.min(100, Math.round((usage.todayRequests / limit) * 100)) : 0;

  return (
    <section className="account-card extras-card" id="settings-usage">
      <div className="extras-head">
        <Activity size={19} />
        <div>
          <h3>AI usage</h3>
          <p>{!usage ? "Loading…" : usage.usingOwnKey ? "Using your own Gemini key: no daily cap." : `Shared server key: ${limit} requests per day.`} Burst limit {usage?.perMinuteLimit ?? "—"}/minute.</p>
        </div>
      </div>
      {usage && (
        <>
          <div className="usage-stats">
            <div><b>{usage.todayRequests}</b><small>requests today{limit ? ` of ${limit}` : ""}</small></div>
            <div><b>{Number(usage.todayTokens).toLocaleString()}</b><small>tokens today</small></div>
            <div><b>{history.reduce((sum, day) => sum + day.requests, 0)}</b><small>requests (30 days)</small></div>
          </div>
          {limit && <div className={`usage-meter ${percent >= 90 ? "high" : ""}`}><i style={{ width: `${percent}%` }} /></div>}
          <div className="usage-bars" aria-label="Requests per day, last 30 days">
            {history.map(day => (
              <i key={day.day} style={{ height: `${Math.max(4, (day.requests / peak) * 100)}%` }} title={`${day.day}: ${day.requests} requests, ${Number(day.tokens).toLocaleString()} tokens`} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Linked sign-in
export function LinkedAccounts({ githubLinked, googleLinked }) {
  return (
    <section className="account-card extras-card">
      <div className="extras-head">
        <Github size={19} />
        <div>
          <h3>Sign-in methods</h3>
          <p>Password sign-in is always available. GitHub or Google link automatically when you sign in with them using this email.</p>
        </div>
      </div>
      <div className="linked-row">
        <span className={githubLinked ? "connection-status connected" : "connection-status"}><i />GitHub {githubLinked ? "linked" : "not linked"}</span>
        <span className={googleLinked ? "connection-status connected" : "connection-status"}><i />Google {googleLinked ? "linked" : "not linked"}</span>
      </div>
    </section>
  );
}
