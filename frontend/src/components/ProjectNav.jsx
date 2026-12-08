import React from "react";
import { Link } from "react-router-dom";
import { Code2, Github, Triangle, LayoutDashboard } from "lucide-react";
import PushDeployButton from "./PushDeploy";

// Shared quick-navigation between a project's Workspace, Manage Git and Manage Vercel.
export default function ProjectNav({ project, current }) {
  if (!project?.id) return null;
  const id = project.id;

  return (
    <nav className="project-nav" aria-label="Project navigation">
      <Link className="project-nav-link" to={`/projects/${id}`}><LayoutDashboard size={14} /> Overview</Link>
      <Link className="project-nav-link" to={`/projects/${id}/workspace`}><Code2 size={14} /> Open Workspace</Link>
      {current !== "git" && <Link className="project-nav-link" to={`/github/manage/${id}`}><Github size={14} /> Manage Git</Link>}
      {current !== "vercel" && <Link className="project-nav-link" to={`/vercel/manage/${id}`}><Triangle size={14} /> Manage Vercel</Link>}
      <span className="project-nav-spacer" />
      <PushDeployButton project={project} className="button primary small" />
    </nav>
  );
}
