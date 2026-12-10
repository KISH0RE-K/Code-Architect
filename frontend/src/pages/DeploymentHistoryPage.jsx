
import React, { useCallback, useEffect, useState } from "react";
import { History, FolderGit2 } from "lucide-react";
import PageHeader from "../components/PageHeader";
import DeploymentHistory from "../components/DeploymentHistory";
import { useApp } from "../context/AppContext";
import { integrationApi } from "../services/api";

export default function DeploymentHistoryPage() {
  const { ownedProjects: projects } = useApp();

  const generatedProjects = (Array.isArray(projects) ? projects : []).filter(
    project =>
      project.status &&
      [
        "GENERATED",
        "PUSHED",
        "DEPLOYED",
        "READY",
        "COMPLETED",
        "COMPLETE",
        "SUCCESS",
        "SUCCESSFUL"
      ].includes(String(project.status).toUpperCase())
  );

  const [selectedProjectId, setSelectedProjectId] = useState("");

  useEffect(() => {
    if (generatedProjects.length === 0) {
      setSelectedProjectId("");
      return;
    }

    const exists = generatedProjects.some(
      project => String(project.id) === String(selectedProjectId)
    );

    if (!exists) {
      setSelectedProjectId(String(generatedProjects[0].id));
    }
  }, [projects, selectedProjectId]);

  const fetchVercelHistory = useCallback(
    projectId => integrationApi.vercelDeployments(projectId),
    []
  );

  const fetchVercelLogs = useCallback(
    deploymentId =>
      integrationApi.vercelLogs(selectedProjectId, deploymentId),
    [selectedProjectId]
  );

  const fetchRenderHistory = useCallback(
    projectId => integrationApi.renderDeployments(projectId),
    []
  );

  const fetchRenderLogs = useCallback(
    (id, type) => integrationApi.renderLogs(selectedProjectId, type),
    [selectedProjectId]
  );

  const selectedProject = generatedProjects.find(
    project => String(project.id) === String(selectedProjectId)
  );

  return (
    <div className="github-page">
      <PageHeader
        title="Deployment History"
        description="View previous frontend and backend deployments, check their status, and inspect deployment logs."
      />

      <section className="github-account-card">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <FolderGit2 size={22} />
          <div style={{ flex: 1 }}>
            <b>Select Project</b>
            <p style={{ margin: "4px 0 0", fontSize: 13 }}>
              Choose a project to view its deployment records.
            </p>
          </div>
        </div>

        {generatedProjects.length > 0 ? (
          <select
            value={selectedProjectId}
            onChange={event => setSelectedProjectId(event.target.value)}
            style={{
              width: "100%",
              marginTop: 14,
              padding: 12,
              borderRadius: 8
            }}
          >
            {generatedProjects.map(project => (
              <option key={project.id} value={String(project.id)}>
                {project.name || `Project ${project.id}`}
              </option>
            ))}
          </select>
        ) : (
          <p style={{ marginTop: 14 }}>
            No generated projects are available yet.
          </p>
        )}
      </section>

      {selectedProject && (
        <>
          <div style={{ margin: "22px 0 14px" }}>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <History size={20} />
              {selectedProject.name || "Selected Project"}
            </h2>
          </div>

          <DeploymentHistory
            key={`vercel-${selectedProjectId}`}
            projectId={selectedProjectId}
            title="Vercel — Frontend Deployments"
            fetchHistory={fetchVercelHistory}
            fetchLogs={fetchVercelLogs}
          />

          <DeploymentHistory
            key={`render-${selectedProjectId}`}
            projectId={selectedProjectId}
            title="Render — Backend Deployments"
            fetchHistory={fetchRenderHistory}
            fetchLogs={fetchRenderLogs}
            showServiceLogs={true}
          />
        </>
      )}
    </div>
  );
}
