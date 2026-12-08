import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutTemplate, Github, Loader2, ShoppingCart, ListTodo, BookOpen, Ticket, BarChart3, Utensils, Download } from "lucide-react";
import { useApp } from "../context/AppContext";
import { projectApi } from "../services/api";

// Stack values match the Create Project option buttons.
export const TEMPLATES = [
  { id: "store", icon: ShoppingCart, name: "E-commerce Store", description: "Online store with product catalogue, cart, checkout and order history.",
    features: ["Product catalogue with search and filters", "Shopping cart", "Checkout and order history", "User authentication", "Admin product management"],
    type: "Web Application", architecture: "Monolithic", stack: ["React", "Spring Boot", "MySQL"] },
  { id: "tasks", icon: ListTodo, name: "Task Manager", description: "Kanban-style task board with projects, due dates and assignees.",
    features: ["Kanban board with drag-and-drop columns", "Projects and labels", "Due dates and reminders", "User authentication", "Activity history"],
    type: "Web Application", architecture: "Monolithic", stack: ["React", "Node.js", "Express", "MongoDB"] },
  { id: "blog", icon: BookOpen, name: "Blog / CMS", description: "Publishing platform with posts, categories, comments and an editor dashboard.",
    features: ["Rich-text post editor", "Categories and tags", "Comments with moderation", "Author dashboard", "SEO-friendly post pages"],
    type: "Web Application", architecture: "Monolithic", stack: ["React", "Node.js", "Express", "MySQL"] },
  { id: "booking", icon: Ticket, name: "Booking System", description: "Appointment booking with availability calendar and confirmations.",
    features: ["Service and staff listings", "Availability calendar", "Booking and cancellation", "Email confirmations", "Admin schedule management"],
    type: "Web Application", architecture: "Monolithic", stack: ["React", "Spring Boot", "MySQL"] },
  { id: "dashboard", icon: BarChart3, name: "Analytics Dashboard", description: "KPI dashboard with charts, filters and CSV export.",
    features: ["KPI summary cards", "Interactive charts", "Date-range filters", "CSV export", "Role-based access"],
    type: "Web Application", architecture: "Monolithic", stack: ["React", "Python", "Flask", "MySQL"] },
  { id: "api", icon: Utensils, name: "REST API Service", description: "Documented REST API for a restaurant menu and orders.",
    features: ["CRUD endpoints for menu items", "Order placement and status", "JWT authentication", "Input validation", "OpenAPI documentation"],
    type: "API / Backend", architecture: "Monolithic", stack: ["Spring Boot", "MySQL"] }
];

export default function StartOptions({ onTemplate }) {
  const { notify, setProjects } = useApp();
  const navigate = useNavigate();
  const [repository, setRepository] = useState("");
  const [branch, setBranch] = useState("");
  const [importing, setImporting] = useState(false);

  async function importRepo(event) {
    event.preventDefault();
    if (!repository.trim()) return;
    setImporting(true);
    try {
      const response = await projectApi.importGitHub({ repository: repository.trim(), branch: branch.trim() || undefined });
      const project = response?.data ?? response;
      setProjects(current => [project, ...current.filter(item => String(item.id) !== String(project.id))]);
      notify(`Imported ${project.name} (${project.generatedFiles ?? project.totalFiles ?? 0} files).`, "success");
      navigate(`/projects/${project.id}/workspace`);
    } catch (error) {
      notify(error.response?.data?.message || "Unable to import the repository.", "error");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="start-options">
      <section className="panel start-section">
        <div className="start-head">
          <h3><LayoutTemplate size={18} /> Start from a template</h3>
          <small>Pre-filled details you can review and edit before generating.</small>
        </div>
        <div className="template-grid">
          {TEMPLATES.map(template => {
            const Icon = template.icon;
            return (
              <button type="button" key={template.id} className="template-card" onClick={() => onTemplate(template)}>
                <i><Icon size={18} /></i>
                <b>{template.name}</b>
                <small>{template.description}</small>
                <span className="template-stack">{template.stack.join(" · ")}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel start-section">
        <div className="start-head">
          <h3><Github size={18} /> Import from GitHub</h3>
          <small>Bring an existing repository into the workspace. Private repos use your saved GitHub token.</small>
        </div>
        <form className="import-form" onSubmit={importRepo}>
          <input value={repository} onChange={event => setRepository(event.target.value)} placeholder="owner/repo or https://github.com/owner/repo" required />
          <input value={branch} onChange={event => setBranch(event.target.value)} placeholder="Branch (default)" />
          <button className="button primary" disabled={importing}>
            {importing ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
            {importing ? "Importing…" : "Import"}
          </button>
        </form>
        <small className="muted">Text files only; build output, dependencies and binaries are skipped (max 400 files).</small>
      </section>
    </div>
  );
}
