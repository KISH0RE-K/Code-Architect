import React, { useState } from "react";
import { ShieldCheck, Loader2 } from "lucide-react";
import { authApi } from "../services/api";

/** Second login step: 6-digit authenticator code or a recovery code. Calls onToken(jwt). */
export default function TwoFactorForm({ challengeToken, onToken, onCancel }) {
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const token = await authApi.loginTwoFactor(challengeToken, code.trim());
      onToken(typeof token === "string" ? token : token?.token);
    } catch (err) {
      setError(err.response?.data?.message || "Verification failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="two-factor-form" onSubmit={submit}>
      <div className="recovery-icon"><ShieldCheck size={26} /></div>
      <h1>Two-factor authentication</h1>
      <p>{useRecovery ? "Enter one of your recovery codes." : "Enter the 6-digit code from your authenticator app."}</p>
      <input
        autoFocus
        className="two-factor-input"
        inputMode={useRecovery ? "text" : "numeric"}
        autoComplete="one-time-code"
        maxLength={useRecovery ? 11 : 7}
        value={code}
        onChange={event => setCode(event.target.value)}
        placeholder={useRecovery ? "xxxxx-xxxxx" : "123456"}
        required
      />
      {error && <p className="form-error">{error}</p>}
      <button className="button primary full-width" disabled={loading}>
        {loading ? <Loader2 size={15} className="spin" /> : null}{loading ? "Verifying…" : "Verify"}
      </button>
      <div className="two-factor-links">
        <button type="button" onClick={() => { setUseRecovery(v => !v); setCode(""); setError(""); }}>
          {useRecovery ? "Use authenticator code" : "Use a recovery code"}
        </button>
        {onCancel && <button type="button" onClick={onCancel}>Back to login</button>}
      </div>
    </form>
  );
}
