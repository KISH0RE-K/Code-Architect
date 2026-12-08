import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Code2, Mail, KeyRound, CheckCircle2, XCircle, Loader2, ArrowLeft } from "lucide-react";
import { authApi } from "../services/api";
import { useApp } from "../context/AppContext";
import PasswordStrength, { passwordPolicyError } from "../components/PasswordStrength";
import PasswordInput from "../components/PasswordInput";

const errorOf = (error, fallback) => error.response?.data?.message || fallback;

function RecoveryShell({ icon: Icon, tone = "primary", title, subtitle, children }) {
  return (
    <div className="recovery-screen">
      <Link className="auth-brand" to="/"><i><Code2 size={18} /></i><b>Code Architect</b></Link>
      <section className="recovery-card">
        <div className={`recovery-icon ${tone}`}><Icon size={26} /></div>
        <h1>{title}</h1>
        {subtitle && <p className="recovery-subtitle">{subtitle}</p>}
        {children}
      </section>
    </div>
  );
}

export function ForgotPassword() {
  const { notify } = useApp();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    try {
      await authApi.forgotPassword(email.trim());
      setSent(true);
    } catch (error) {
      notify(errorOf(error, "Unable to send the reset email."), "error");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <RecoveryShell icon={Mail} tone="success" title="Check your inbox"
        subtitle={<>If an account exists for <b>{email}</b>, we sent a password reset link. It expires in 30 minutes.</>}>
        <button className="button secondary full-width" onClick={() => setSent(false)}>Use a different email</button>
        <Link className="recovery-back" to="/login"><ArrowLeft size={14} /> Back to login</Link>
      </RecoveryShell>
    );
  }

  return (
    <RecoveryShell icon={KeyRound} title="Forgot your password?" subtitle="Enter your account email and we'll send you a secure reset link.">
      <form onSubmit={submit} className="recovery-form">
        <label>Email address
          <input type="email" required autoFocus value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" />
        </label>
        <button className="button primary full-width" disabled={loading}>
          {loading ? <Loader2 size={15} className="spin" /> : null}{loading ? "Sending…" : "Send reset link"}
        </button>
      </form>
      <Link className="recovery-back" to="/login"><ArrowLeft size={14} /> Back to login</Link>
    </RecoveryShell>
  );
}

export function ResetPassword() {
  const { notify, logout } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const policy = passwordPolicyError(password);
    if (policy) return setError(policy);
    if (password !== confirm) return setError("Passwords do not match.");
    setError("");
    setLoading(true);
    try {
      await authApi.resetPassword(token, password);
      // Any session in this browser belongs to the old password (now revoked server-side).
      logout();
      notify("Password updated. Sign in with your new password.", "success");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(errorOf(err, "Unable to reset password."));
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <RecoveryShell icon={XCircle} tone="error" title="Invalid reset link" subtitle="This link is missing its token. Request a new reset email.">
        <Link className="button primary full-width" to="/forgot-password">Request new link</Link>
      </RecoveryShell>
    );
  }

  return (
    <RecoveryShell icon={KeyRound} title="Set a new password" subtitle="Choose a strong password you haven't used before.">
      <form onSubmit={submit} className="recovery-form">
        <label>New password
          <PasswordInput required autoFocus value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" placeholder="At least 8 characters" label="new password" />
        </label>
        <PasswordStrength value={password} />
        <label>Confirm password
          <PasswordInput required value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" label="confirm password" />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="button primary full-width" disabled={loading}>
          {loading ? <Loader2 size={15} className="spin" /> : null}{loading ? "Updating…" : "Update password"}
        </button>
      </form>
    </RecoveryShell>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [state, setState] = useState(token ? "loading" : "error");
  const [message, setMessage] = useState(token ? "" : "This verification link is missing its token.");
  const started = useRef(false);

  useEffect(() => {
    // Tokens are single-use: guard against a double effect run.
    if (!token || started.current) return;
    started.current = true;
    authApi.verifyEmail(token)
      .then(result => { setState("success"); setMessage(result?.message || "Email verified."); })
      .catch(error => { setState("error"); setMessage(errorOf(error, "This verification link is invalid or has expired.")); });
  }, [token]);

  if (state === "loading") {
    return <RecoveryShell icon={Loader2} title="Verifying your email…" subtitle="This only takes a moment." />;
  }

  return state === "success" ? (
    <RecoveryShell icon={CheckCircle2} tone="success" title="Email verified" subtitle={message}>
      <Link className="button primary full-width" to="/login">Continue to login</Link>
    </RecoveryShell>
  ) : (
    <RecoveryShell icon={XCircle} tone="error" title="Verification failed" subtitle={message}>
      <Link className="button primary full-width" to="/login?resend=1">Request a new link</Link>
    </RecoveryShell>
  );
}
