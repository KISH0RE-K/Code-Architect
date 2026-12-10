
import React from "react";
import { Link } from "react-router-dom";
import { Code2, Github, Rocket, LayoutDashboard } from "lucide-react";
import { isProjectOwner } from "../context/AppContext";

// Shared quick-navigation between a project's Workspace, Manage Git and Manage Deployment.
export default function ProjectNav({ project, current }) {
  if (!project?.id) return null;

  const id = project.id;
  const owner = isProjectOwner(project);

  return (
    <nav className="project-nav" aria-label="Project navigation">
      <Link className="project-nav-link" to={`/projects/${id}`}>
        <LayoutDashboard size={14} />
        Overview
      </Link>

      <Link className="project-nav-link" to={`/projects/${id}/workspace`}>
        <Code2 size={14} />
        Open Workspace
      </Link>

      {owner && current !== "git" && (
        <Link className="project-nav-link" to={`/github/manage/${id}`}>
          <Github size={14} />
          Manage Git
        </Link>
      )}

      {owner && current !== "vercel" && current !== "deployment" && (
        <Link className="project-nav-link" to={`/deployments/manage/${id}`}>
          <Rocket size={14} />
          Manage Deployment
        </Link>
      )}

      <span className="project-nav-spacer" />
    </nav>
  );
}
