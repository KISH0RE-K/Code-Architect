
import { credentialApi } from "../services/api";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  PROJECT_STATUS,
  normalizeProjectStatus,
  getProjectStatusLabel,
  getProjectStatusGroup
} from "../constants/projectStatus";
import {
  Plus,
  Sparkles,
  Github,
  Triangle,
  ArrowUpRight,
  FolderKanban,
  Activity,
  Code2,
  Rocket,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  Upload,
  X,
  RefreshCw,
  CheckCircle2,
  Clock3,
  XCircle
} from "lucide-react";
import PageHeader from "../components/PageHeader";
import { useApp } from "../context/AppContext";

export default function Dashboard() {
  const { user, projects = [], ownedProjects = [] } = useApp();

  // Integration status reflects whether credentials are saved. It does not
  // claim that a third-party token has been remotely verified.
  const [integrationStatus, setIntegrationStatus] = useState({
    gemini: false,
    github: false,
    vercel: false,
    render: false
  });
  const [loadingIntegrations, setLoadingIntegrations] = useState(true);
  const [refreshingIntegrations, setRefreshingIntegrations] = useState(false);
  const [integrationError, setIntegrationError] = useState("");
  const [lastIntegrationCheck, setLastIntegrationCheck] = useState(null);

  const loadIntegrationStatus = async ({ silent = false } = {}) => {
    if (silent) setRefreshingIntegrations(true);
    else setLoadingIntegrations(true);

    try {
      const result = await credentialApi.status();
      setIntegrationStatus({
        gemini: Boolean(result?.gemini ?? result?.geminiConfigured ?? result?.geminiConnected),
        github: Boolean(result?.github ?? result?.githubConfigured ?? result?.githubConnected),
        vercel: Boolean(result?.vercel ?? result?.vercelConfigured ?? result?.vercelConnected),
        render: Boolean(result?.render ?? result?.renderConfigured ?? result?.renderConnected)
      });
      setIntegrationError("");
      setLastIntegrationCheck(new Date());
    } catch (error) {
      console.error("Failed to load integration status:", error);
      setIntegrationError("Unable to refresh integration credentials.");
    } finally {
      setLoadingIntegrations(false);
      setRefreshingIntegrations(false);
    }
  };

  useEffect(() => {
    loadIntegrationStatus();

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") {
        loadIntegrationStatus({ silent: true });
      }
    };

    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadIntegrationStatus({ silent: true });
      }
    }, 60000);

    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.clearInterval(intervalId);
    };
  }, []);

  // Show onboarding only when Auth.jsx marks a successful registration.
  // Re-check on mount and whenever the authenticated email becomes available.
  const [showSetup, setShowSetup] = useState(() => {
    const pendingEmail = sessionStorage.getItem("ca_onboarding_pending_email");
    const storedUser = JSON.parse(localStorage.getItem("ca_user") || "null");
    return Boolean(
      pendingEmail &&
      storedUser?.email &&
      pendingEmail === storedUser.email.trim().toLowerCase()
    );
  });

  useEffect(() => {
    const pendingEmail = sessionStorage.getItem("ca_onboarding_pending_email");
    const currentEmail = user?.email?.trim().toLowerCase();

    setShowSetup(Boolean(pendingEmail && currentEmail && pendingEmail === currentEmail));
  }, [user?.email]);

  const [showKeys, setShowKeys] = useState({});
  const [profileImage, setProfileImage] = useState(null);
  const [savingSetup, setSavingSetup] = useState(false);

  const [form, setForm] = useState({
    fullName: user?.name || "",
    geminiKey: "",
    githubToken: "",
    vercelToken: ""
  });

  const [message, setMessage] = useState("");

  // Update form fields
  const updateField = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  // Show/hide API tokens
  const toggleVisibility = (field) => {
    setShowKeys(prev => ({
      ...prev,
      [field]: !prev[field]
    }));
  };

  // Complete workspace setup
  const completeSetup = async (e) => {
    e.preventDefault();

    const requiredFields = [
      ["fullName", "full name"],
      ["geminiKey", "Gemini API key"],
      ["githubToken", "GitHub personal access token"],
      ["vercelToken", "Vercel access token"]
    ];

    const missingField = requiredFields.find(
      ([field]) => !String(form[field] ?? "").trim()
    );

    if (missingField) {
      const [field, label] = missingField;
      setMessage(`Please enter your ${label}. This field is required.`);

      // Focus the first missing field so the user can complete it immediately.
      const missingInput = document.querySelector(
        `.onboarding-modal [name="${field}"]`
      );
      missingInput?.focus();
      return;
    }

    setSavingSetup(true);
    setMessage("");

    try {
      const credentials = {
        geminiKey: form.geminiKey.trim(),
        githubToken: form.githubToken.trim(),
        vercelToken: form.vercelToken.trim()
      };

      await credentialApi.save(credentials);

      const updatedUser = {
        ...user,
        name: form.fullName.trim()
      };

      localStorage.setItem(
        "ca_user",
        JSON.stringify(updatedUser)
      );

      // Consume the one-time registration marker only after setup is saved.
      sessionStorage.removeItem("ca_onboarding_pending_email");

      setForm(prev => ({
        ...prev,
        geminiKey: "",
        githubToken: "",
        vercelToken: ""
      }));

      setShowSetup(false);
      window.location.reload();

    } catch (error) {
      console.error("Onboarding error:", error);

      setMessage(
        error.response?.data?.message ||
        "Unable to save your credentials. Please check your backend and try again."
      );

    } finally {
      setSavingSetup(false);
    }
  };

  

  // Sort projects by newest creation date
  const recentProjects = [...projects].sort((a, b) => {
    const dateA = Date.parse(
      a.createdAt || a.updatedAt || ""
    ) || 0;

    const dateB = Date.parse(
      b.createdAt || b.updatedAt || ""
    ) || 0;

    return (
      Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
      dateB - dateA ||
      Number(b.id || 0) - Number(a.id || 0)
    );
  });

  // Successfully generated projects
  
const completedProjects = projects.filter(project => {

    const status = normalizeProjectStatus(project.status);

    return [
        PROJECT_STATUS.GENERATED,
        PROJECT_STATUS.PUSHED,
        PROJECT_STATUS.DEPLOYED
    ].includes(status);

}).length;


  // Projects successfully pushed to GitHub
  const githubPushedProjects = ownedProjects.filter(project =>
    project.githubStatus === "PUSHED" ||
    Boolean(String(project.githubUrl || project.github_url || "").trim())
  ).length;

  // Live deployments
  const liveDeployments = ownedProjects.filter(project =>
    Boolean(String(project.liveUrl || project.live_url || "").trim())
  ).length;

  // Dashboard statistics
  const stats = [
    [
      FolderKanban,
      "Total Projects",
      projects.length,
      "All your projects"
    ],
    [
      Code2,
      "Completed Projects",
      completedProjects,
      "Successfully completed"
    ],
    [
      Github,
      "GitHub Pushed",
      githubPushedProjects,
      "Projects with GitHub repositories"
    ],
    [
      Rocket,
      "Live Deployments",
      liveDeployments,
      "Projects with live URLs"
    ]
  ];

  // Credential input field
  const credentialField = (
    label,
    name,
    placeholder
  ) => (
    <div className="onboarding-field">
      <label htmlFor={`onboarding-${name}`}>
        {label} <span aria-hidden="true">*</span>
      </label>

      <div className="onboarding-password">
        <input
          type={showKeys[name] ? "text" : "password"}
          id={`onboarding-${name}`}
          name={name}
          value={form[name]}
          onChange={updateField}
          placeholder={placeholder}
          autoComplete="off"
          required
        />

        <button
          type="button"
          onClick={() => toggleVisibility(name)}
          aria-label="Toggle token visibility"
        >
          {showKeys[name]
            ? <EyeOff size={17} />
            : <Eye size={17} />
          }
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Dashboard Header */}
      <PageHeader
        title={`Welcome back, ${
          user?.name?.split(" ")[0] || "User"
        }`}
        description="What are we building today?"
        action={
          <span className="status-pill">
            <i /> Workspace Active
          </span>
        }
      />

      {/* Dashboard Hero */}
      <section className="dashboard-hero">
        <div>
          <small>YOUR AI DEVELOPMENT PARTNER</small>

          <h2>Your next idea starts here.</h2>

          <p>
            Generate, test and deploy applications with AI.
          </p>

          <Link
            className="button light"
            to="/create-project"
          >
            <Sparkles size={15} />
            Create New Project
            <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="hero-rocket">
          <div className="orbit" />
          <Code2 size={75} />
          <Rocket size={35} />
          <Sparkles />
        </div>
      </section>

      {/* Dashboard Statistics */}
      <div className="stats-grid">
        {stats.map(([Icon, title, value, desc]) => (
          <div className="stat-card" key={title}>
            <div className="stat-label">
              <Icon size={16} />
              <span>{title}</span>
            </div>

            <h2>{value}</h2>

            <small>{desc}</small>
          </div>
        ))}
      </div>

      {/* Dashboard Content */}
      <div className="dashboard-grid">

        {/* Recent Projects */}
        <section className="panel recent-panel">
          <div className="panel-heading">
            <div>
              <h3>Recent Projects</h3>

              <p>
                Continue working on your latest applications
              </p>
            </div>

            <Link to="/projects">
              View All <ArrowUpRight size={13} />
            </Link>
          </div>

          {recentProjects.length > 0 ? (
            recentProjects.slice(0, 4).map((p, i) => (
              <Link
                className="project-row"
                to={`/projects/${p.id}/workspace`}
                key={p.id}
              >
                <i className="project-icon dash-project-icon">
                  <Code2 size={17} />
                </i>

                <span>
                  <b>{p.name}</b>

                  <small>
                    {p.description ||
                      "Full-stack application"}
                  </small>
                </span>

                {(() => {
                  const group = getProjectStatusGroup(p.status);
                  const labels = {
                    pending: "Pending",
                    generated: "Generated",
                    pushed: "Pushed",
                    deployed: "Deployed",
                    failed: "Failed"
                  };
                  return (
                    <span className={`dash-status mp-status-${group}`}>
                      {["generated", "pushed", "deployed"].includes(group) && (
                        <CheckCircle2 size={13} />
                      )}
                      {group === "pending" && <Clock3 size={13} />}
                      {group === "failed" && <XCircle size={13} />}
                      {labels[group] || getProjectStatusLabel(p.status)}
                    </span>
                  );
                })()}

                <ArrowUpRight size={14} />
              </Link>
            ))
          ) : (
            <p>
              No projects yet. Create your first project
              to get started.
            </p>
          )}
        </section>

        {/* Right Column */}
        <div className="right-column">
          {/* Integration Status */}
          <section className="panel">
            <div className="integration-panel-heading">
              <h3>
                <Activity size={17} />
                Integration Status
              </h3>

              <div className="integration-panel-actions">
                <button
                  type="button"
                  onClick={() => loadIntegrationStatus({ silent: true })}
                  disabled={refreshingIntegrations || loadingIntegrations}
                  aria-label="Refresh integration status"
                  title="Refresh status"
                >
                  <RefreshCw
                    size={16}
                    className={refreshingIntegrations ? "spin" : ""}
                  />
                </button>

                <Link to="/settings">Manage</Link>
              </div>
            </div>

            {[
              {
                name: "Gemini",
                description: "AI code generation",
                icon: Sparkles,
                connected: integrationStatus.gemini,
                url: "/settings"
              },
              {
                name: "GitHub",
                description: "Source control",
                icon: Github,
                connected: integrationStatus.github,
                url: "/github"
              },
              {
                name: "Vercel",
                description: "Application deployment",
                icon: Triangle,
                connected: integrationStatus.vercel,
                url: "/vercel"
              },
              {
                name: "Render",
                description: "Backend hosting credentials",
                icon: Rocket,
                connected: integrationStatus.render,
                url: "/deployments"
              }
            ].map(item => {
              const Icon = item.icon;

              return (
                <div className="integration-row" key={item.name}>
                  <Icon size={19} />

                  <span>
                    <b>{item.name}</b>
                    <small>{item.description}</small>
                  </span>

                  <label className={`badge ${item.connected ? "green" : ""}`}>
                    {loadingIntegrations
                      ? "Checking..."
                      : item.connected
                        ? "Credentials saved"
                        : "Not configured"}
                  </label>

                  <Link to={item.url}>›</Link>
                </div>
              );
            })}

            <p className="integration-status-note">
              Status indicates saved credentials, not a live verification of each
              provider token.
              {lastIntegrationCheck
                ? ` Last checked ${lastIntegrationCheck.toLocaleTimeString()}.`
                : ""}
            </p>

            {integrationError && (
              <p className="integration-status-error" role="alert">
                {integrationError}
              </p>
            )}
          </section>
        </div>
      </div>

      {/* Workspace Onboarding */}
      {showSetup && (
        <div className="onboarding-overlay">
          <form className="onboarding-modal onboarding-modal-pro" onSubmit={completeSetup}>
            <aside className="onboarding-brand-panel">
              <div className="onboarding-brand">
                <span className="onboarding-brand-icon"><Code2 size={22} /></span>
                <strong>Code Architect</strong>
              </div>

              <div className="onboarding-brand-copy">
                <span className="onboarding-kicker">YOUR DEVELOPMENT WORKSPACE</span>
                <h2>Set Up Your <em>Workspace</em></h2>
                <p>Connect your essential tools to unlock the full power of Code Architect.</p>
              </div>

              <div className="onboarding-illustration" aria-hidden="true">
                <div className="onboarding-orbit" />
                <div className="onboarding-laptop"><Code2 size={54} /></div>
                <span className="onboarding-float onboarding-float-gemini"><Sparkles size={24} /></span>
                <span className="onboarding-float onboarding-float-github"><Github size={25} /></span>
                <span className="onboarding-float onboarding-float-vercel"><Triangle size={23} /></span>
              </div>

              <ul className="onboarding-benefits">
                <li><ShieldCheck size={17} /> Generate code with Gemini</li>
                <li><ShieldCheck size={17} /> Push and manage code on GitHub</li>
                <li><ShieldCheck size={17} /> Deploy applications on Vercel</li>
              </ul>
            </aside>

            <section className="onboarding-form-panel">
              <header className="onboarding-form-heading">
                <div className="onboarding-form-symbol"><Rocket size={25} /></div>
                <div>
                  <span className="onboarding-kicker">ONE-TIME SETUP</span>
                  <h1>Complete Workspace Setup</h1>
                  <p>Provide the following details to continue. All fields are required except your profile photo.</p>
                </div>
              </header>

              <div className="onboarding-profile-row">
                <label className="onboarding-avatar-upload" htmlFor="onboarding-profile-picture">
                  {profileImage ? <img src={profileImage} alt="Profile preview" /> : <User size={35} />}
                  <span><Upload size={13} /></span>
                </label>
                <input
                  className="onboarding-file-input"
                  id="onboarding-profile-picture"
                  type="file"
                  accept="image/*"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) setProfileImage(URL.createObjectURL(file));
                  }}
                />
                <div className="onboarding-profile-field">
                  <label htmlFor="onboarding-fullName">Full Name <span>*</span></label>
                  <input
                    id="onboarding-fullName"
                    name="fullName"
                    value={form.fullName}
                    onChange={updateField}
                    placeholder="Enter your full name"
                    autoComplete="name"
                    required
                  />
                  <small>Profile photo is optional</small>
                </div>
              </div>

              <div className="onboarding-integration-card onboarding-gemini-card">
                <div className="onboarding-integration-info">
                  <span className="onboarding-integration-icon"><Sparkles size={23} /></span>
                  <div><h3>Gemini Integration</h3><p>Connect your Gemini API key for AI project generation.</p></div>
                </div>
                <div className="onboarding-integration-input">
                  {credentialField("Gemini API Key", "geminiKey", "Enter your Gemini API key")}
                </div>
              </div>

              <div className="onboarding-integration-card">
                <div className="onboarding-integration-info">
                  <span className="onboarding-integration-icon github"><Github size={23} /></span>
                  <div><h3>GitHub Integration</h3><p>Connect GitHub to create and push repositories.</p></div>
                </div>
                <div className="onboarding-integration-input">
                  {credentialField("GitHub Personal Access Token", "githubToken", "Enter your GitHub token")}
                </div>
              </div>

              <div className="onboarding-integration-card">
                <div className="onboarding-integration-info">
                  <span className="onboarding-integration-icon vercel"><Triangle size={23} /></span>
                  <div><h3>Vercel Integration</h3><p>Connect Vercel to deploy your applications.</p></div>
                </div>
                <div className="onboarding-integration-input">
                  {credentialField("Vercel Access Token", "vercelToken", "Enter your Vercel token")}
                </div>
              </div>

              <div className="onboarding-security">
                <ShieldCheck size={20} />
                <span>Your integration credentials are stored securely through the backend and reused across your projects.</span>
              </div>

              {message && <p className="onboarding-message" role="alert">{message}</p>}

              <button className="onboarding-submit" type="submit" disabled={savingSetup}>
                {savingSetup ? "Saving Workspace..." : "Complete Workspace Setup"}
                {!savingSetup && <ArrowUpRight size={18} />}
              </button>
            </section>
          </form>
        </div>
      )}
    </>
  );
}
