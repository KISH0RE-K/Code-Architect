import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Code2, Loader2, XCircle } from "lucide-react";
import { useApp } from "../context/AppContext";
import { profileApi } from "../services/api";
import TwoFactorForm from "../components/TwoFactorForm";

// Landing page for GitHub/Google sign-in. The backend puts the result in the URL fragment.
export default function OAuthCallback() {
  const { setUser, notify } = useApp();
  const navigate = useNavigate();
  const [state, setState] = useState({ phase: "loading" });
  const done = useRef(false);

  async function finish(token) {
    localStorage.setItem("ca_token", token);
    try {
      const profile = await profileApi.get();
      const user = { name: profile?.name || profile?.email, email: profile?.email };
      localStorage.setItem("ca_user", JSON.stringify(user));
      setUser(user);
      notify("Signed in successfully.", "success");
      navigate("/dashboard", { replace: true });
    } catch {
      localStorage.removeItem("ca_token");
      setState({ phase: "error", message: "Signed in, but your profile could not be loaded. Try again." });
    }
  }

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    // Drop the token from the address bar/history right away.
    window.history.replaceState(null, "", window.location.pathname);
    if (params.get("token")) finish(params.get("token"));
    else if (params.get("challenge")) setState({ phase: "2fa", challenge: params.get("challenge") });
    else setState({ phase: "error", message: params.get("error") || "Sign-in failed." });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="recovery-screen">
      <Link className="auth-brand" to="/"><i><Code2 size={18} /></i><b>Code Architect</b></Link>
      <section className="recovery-card">
        {state.phase === "loading" && <><div className="recovery-icon"><Loader2 size={26} className="spin" /></div><h1>Signing you in…</h1></>}
        {state.phase === "2fa" && <TwoFactorForm challengeToken={state.challenge} onToken={finish} onCancel={() => navigate("/login")} />}
        {state.phase === "error" && (
          <>
            <div className="recovery-icon error"><XCircle size={26} /></div>
            <h1>Sign-in failed</h1>
            <p className="recovery-subtitle">{state.message}</p>
            <Link className="button primary full-width" to="/login">Back to login</Link>
          </>
        )}
      </section>
    </div>
  );
}
