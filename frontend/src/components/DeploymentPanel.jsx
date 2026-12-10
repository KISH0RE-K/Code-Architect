import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  Rocket
} from "lucide-react";
import DeploymentHistory from "./DeploymentHistory";

export default function DeploymentPanel({
  eyebrow,
  icon: Icon,
  title,
  subtitle,
  status,
  working,
  liveUrl,
  liveButtonLabel = "View Live",
  primaryLabel,
  onPrimary,
  onRefresh,
  details = [],
  infoOpen,
  onToggleInfo,
  infoMessage,
  errorMessage,
  hasAttempt,
  emptyMessage,
  extraContent = null,
  historyProps
}) {
  const ready = status === "DEPLOYED";
  const failed = status === "FAILED";
  const deploying = status === "DEPLOYING";

  return (
    <div className="deploy-panel-col">
      {/* Status & Primary Action Card */}
      <section className="github-account-card">
        <div className="github-account-main">
          <div className="github-account-icon">
            <Icon size={24} />
          </div>

          <div className="github-account-details">
            <span className="github-eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
            <p>{subtitle}</p>

            <div className="github-connection-line">
              {ready ? (
                <>
                  <CheckCircle2 size={15} />
                  Deployment is live.
                </>
              ) : failed ? (
                <>
                  <AlertCircle size={15} />
                  Latest deployment failed.
                </>
              ) : deploying ? (
                <>
                  <Clock3 size={15} />
                  Deployment is in progress.
                </>
              ) : (
                <>
                  <Rocket size={15} />
                  Not deployed yet.
                </>
              )}
            </div>
          </div>
        </div>

        {extraContent}

        <div
          className="github-project-actions"
          style={{ marginTop: 18, justifyContent: "flex-end", flexWrap: "wrap" }}
        >
          {liveUrl && (
            <a
              className="github-button github-button-outline"
              href={liveUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={15} />
              {liveButtonLabel}
            </a>
          )}
        </div>
      </section>

      {/* Latest Deployment Details Grid */}
      <section className="github-account-card">
        <div
          className="github-section-heading"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12
          }}
        >
          <div>
            <span className="github-eyebrow">DEPLOYMENT DETAILS</span>
            <h2>Latest Deployment</h2>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="github-button github-button-outline"
              onClick={onRefresh}
              disabled={working}
            >
              <RefreshCw size={15} className={working ? "github-spin" : ""} />
              Refresh Status
            </button>

            <button
              type="button"
              onClick={onToggleInfo}
              title="View deployment information"
              aria-label="View deployment information"
              aria-expanded={infoOpen}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                border: "none",
                background: "transparent",
                padding: 4,
                cursor: "pointer",
                color: failed ? "#d97706" : "#64748b",
                borderRadius: 6
              }}
            >
              {failed ? (
                <AlertCircle size={22} />
              ) : deploying ? (
                <Loader2 className="github-spin" size={22} />
              ) : ready ? (
                <CheckCircle2 color="#26945a" size={22} />
              ) : (
                <Info size={22} />
              )}
            </button>
          </div>
        </div>

        {infoOpen && (
          <div className="github-result github-result-error" style={{ marginTop: 14 }}>
            <Info size={18} />
            <div>
              <b>Deployment information</b>
              <p>{infoMessage}</p>
            </div>
          </div>
        )}

        <div className="vercel-manage-details">
          {details.map(item => (
            <div key={item.label}>
              <small>{item.label}</small>
              <b title={item.title || ""}>{item.value || "Not available yet"}</b>
            </div>
          ))}
        </div>

        {errorMessage && !infoOpen && (
          <div className="github-result github-result-error" style={{ marginTop: 14 }}>
            <AlertCircle size={18} />
            <div>
              <b>Deployment error</b>
              <p>{errorMessage}</p>
            </div>
          </div>
        )}

        {!hasAttempt && (
          <p style={{ marginTop: 14, color: "#777" }}>{emptyMessage}</p>
        )}
      </section>

      {/* History + Logs */}
      <DeploymentHistory {...historyProps} />
    </div>
  );
}