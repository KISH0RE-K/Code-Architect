
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Plus,
  Trash2,
  ArrowRight,
  BookmarkCheck,
  Code2,
  Github,
  Loader2,
  Download
} from "lucide-react";
import PageHeader from "../components/PageHeader";
import { TEMPLATES } from "../components/StartOptions";
import MyTemplates from "../components/MyTemplates";
import { useApp } from "../context/AppContext";
import { projectApi } from "../services/api";

const STORAGE_KEY = "codeArchitectSavedTemplates";

function loadSavedTemplates() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

    if (!Array.isArray(saved)) return [];

    return saved.map(({ icon, ...template }) => template);
  } catch {
    return [];
  }
}

export default function Templates() {
  const navigate = useNavigate();
  const { notify, setProjects } = useApp();

  const [search, setSearch] = useState("");
  const [savedTemplates, setSavedTemplates] = useState(loadSavedTemplates);
  const [repository, setRepository] = useState("");
  const [branch, setBranch] = useState("");
  const [importing, setImporting] = useState(false);

  const filteredTemplates = TEMPLATES.filter(template =>
    `${template.name} ${template.description} ${(template.stack || []).join(" ")}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function useTemplate(template) {
    const { icon, ...templateData } = template;

    navigate("/create-project", {
      state: { template: templateData }
    });
  }

  function saveTemplate(template) {
    if (savedTemplates.some(item => item.name === template.name)) {
      notify("This template is already saved.", "error");
      return;
    }

    const { icon, ...templateData } = template;

    const updated = [
      ...savedTemplates,
      { ...templateData, id: `saved-${Date.now()}` }
    ];

    setSavedTemplates(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    notify("Template saved successfully.", "success");
  }

  function deleteTemplate(id) {
    const updated = savedTemplates.filter(item => item.id !== id);

    setSavedTemplates(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    notify("Saved template removed.", "success");
  }

  async function importRepo(event) {
    event.preventDefault();

    if (!repository.trim()) return;

    setImporting(true);

    try {
      const response = await projectApi.importGitHub({
        repository: repository.trim(),
        branch: branch.trim() || undefined
      });

      const project = response?.data?.data ?? response?.data ?? response;

      if (!project?.id) {
        throw new Error(
          "Repository imported, but project details were not returned."
        );
      }

      setProjects(current => [
        project,
        ...current.filter(
          item => String(item.id) !== String(project.id)
        )
      ]);

      notify(
        `Imported ${project.name} (${project.generatedFiles ?? project.totalFiles ?? 0} files).`,
        "success"
      );

      navigate(`/projects/${project.id}/workspace`);
    } catch (error) {
      notify(
        error.response?.data?.message ||
        error.message ||
        "Unable to import the repository.",
        "error"
      );
    } finally {
      setImporting(false);
    }
  }

  function TemplateCard({ template, saved = false }) {
    const Icon = saved ? Code2 : template.icon || Code2;

    return (
      <article className="template-card">
        <i>
          <Icon size={19} />
        </i>

        <b>{template.name}</b>

        <small>{template.type || "Web Application"}</small>

        <p style={{
          margin: "5px 0",
          fontSize: 12.5,
          lineHeight: 1.6,
          color: "#6c6680"
        }}>
          {template.description}
        </p>

        <div style={{ marginTop: 5 }}>
          <strong style={{ fontSize: 11 }}>KEY FEATURES</strong>

          <ul style={{
            margin: "6px 0",
            paddingLeft: 18,
            fontSize: 12,
            lineHeight: 1.8,
            color: "#6c6680"
          }}>
            {(template.features || []).slice(0, 3).map((feature, index) => (
              <li key={index}>{feature}</li>
            ))}
          </ul>
        </div>

        <div className="template-stack">
          {(template.stack || []).join(" · ")}
        </div>

        <div style={{
          display: "flex",
          gap: 8,
          width: "100%",
          marginTop: 12
        }}>
          <button
            type="button"
            className="button primary"
            style={{ flex: 1 }}
            onClick={() => useTemplate(template)}
          >
            Use Template <ArrowRight size={14} />
          </button>

          <button
            type="button"
            className="button secondary"
            title={saved ? "Remove saved template" : "Save template"}
            onClick={() =>
              saved
                ? deleteTemplate(template.id)
                : saveTemplate(template)
            }
          >
            {saved ? <Trash2 size={15} /> : <Plus size={15} />}
          </button>
        </div>
      </article>
    );
  }

  return (
    <div className="page-content">
      <PageHeader
        title="Project Templates"
        description="Explore ready-made templates, save your favourites, and import existing repositories."
      />

      <div className="start-options">

        <MyTemplates onUse={useTemplate} />

        <section className="panel">
          <div className="start-head">
            <h3>
              <Search size={17} />
              Find a Template
            </h3>
            <small>
              Search by project name, description, or technology.
            </small>
          </div>

          <div className="search-box" style={{ width: "100%", marginTop: 14 }}>
            <Search size={17} />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search templates or technologies..."
            />
          </div>
        </section>

        <section>
          <div className="start-head">
            <h3>
              <Code2 size={17} />
              Available Templates
            </h3>
            <small>
              Start with a foundation and customize it for your project.
            </small>
          </div>

          <div style={{
            fontSize: 12,
            color: "#8b85a0",
            marginTop: 8
          }}>
            {filteredTemplates.length} templates available
          </div>

          {filteredTemplates.length > 0 ? (
            <div className="template-grid">
              {filteredTemplates.map(template => (
                <TemplateCard
                  key={template.id || template.name}
                  template={template}
                />
              ))}
            </div>
          ) : (
            <div className="panel" style={{
              marginTop: 14,
              padding: 25,
              textAlign: "center"
            }}>
              <Search size={24} />
              <p style={{ color: "#8b85a0", fontSize: 13 }}>
                No templates match your search.
              </p>
            </div>
          )}
        </section>

        <section>
          <div className="start-head">
            <h3>
              <BookmarkCheck size={17} />
              Saved Templates
            </h3>
            <small>
              Your personally saved templates for future projects.
            </small>
          </div>

          {savedTemplates.length > 0 ? (
            <div className="template-grid">
              {savedTemplates.map(template => (
                <TemplateCard
                  key={template.id}
                  template={template}
                  saved
                />
              ))}
            </div>
          ) : (
            <div className="panel" style={{
              marginTop: 14,
              padding: 20,
              display: "flex",
              alignItems: "center",
              gap: 12
            }}>
              <BookmarkCheck size={22} color="#8b85a0" />
              <div>
                <b style={{ fontSize: 13 }}>
                  No saved templates yet
                </b>
                <p style={{
                  margin: "5px 0 0",
                  color: "#8b85a0",
                  fontSize: 12
                }}>
                  Select the plus icon on an available template to save it here.
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="start-head">
            <h3>
              <Github size={18} />
              Import from GitHub
            </h3>
            <small>
              Bring an existing repository into your Code Architect workspace.
            </small>
          </div>

          <form className="import-form" onSubmit={importRepo}>
            <input
              value={repository}
              onChange={event => setRepository(event.target.value)}
              placeholder="GitHub repository URL or owner/repo"
              required
            />

            <input
              value={branch}
              onChange={event => setBranch(event.target.value)}
              placeholder="Branch (optional, defaults to main)"
            />

            <button
              type="submit"
              className="button primary"
              disabled={importing}
            >
              {importing ? (
                <Loader2 size={15} className="spin" />
              ) : (
                <Download size={15} />
              )}

              {importing ? "Importing..." : "Import Repository"}
            </button>
          </form>

          <small style={{
            color: "#8b85a0",
            fontSize: 11.5,
            lineHeight: 1.6
          }}>
            Text files only. Build output, dependencies, and binaries are skipped.
            Maximum 400 files. Private repositories require a saved GitHub token.
          </small>
        </section>

      </div>
    </div>
  );
}
