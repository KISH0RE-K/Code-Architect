import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, Bookmark, Loader2, Trash2 } from "lucide-react";
import { templateApi } from "../services/api";
import { useApp } from "../context/AppContext";

const unwrap = response => response?.data?.data ?? response?.data ?? response;

const TYPE_LABEL = {
  FULLSTACK: "Web Application",
  MOBILE: "Mobile Application",
  BACKEND: "API / Backend"
};

const capitalize = value =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase() : "Monolithic";

// Same shape as the built-in templates, so CreateProject pre-fills it the same way.
export function toUiTemplate(template) {
  return {
    id: `mine-${template.id}`,
    name: template.name,
    description: template.description || "",
    features: template.features || [],
    type: TYPE_LABEL[template.projectType] || "Web Application",
    architecture: capitalize(template.architecture),
    stack: [template.frontendFramework, template.backendFramework, template.databaseType].filter(Boolean)
  };
}

export default function MyTemplates({ onUse }) {
  const { notify } = useApp();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const result = unwrap(await templateApi.list());
      setItems(Array.isArray(result) ? result : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function remove(item) {
    if (!window.confirm(`Delete the template "${item.name}"?`)) return;
    try {
      await templateApi.remove(item.id);
      setItems(previous => previous.filter(entry => entry.id !== item.id));
      notify("Template deleted.", "success");
    } catch (error) {
      notify(error.response?.data?.message || "Could not delete the template.", "error");
    }
  }

  return (
    <section>
      <div className="start-head">
        <h3><Bookmark size={17} /> My templates</h3>
        <small>Templates you saved from your own projects (description and stack, no code).</small>
      </div>

      {loading ? (
        <p style={{ marginTop: 14 }}><Loader2 size={14} className="spin" /> Loading…</p>
      ) : items.length === 0 ? (
        <div className="panel" style={{ marginTop: 14, padding: 20, color: "#8b85a0", fontSize: 12 }}>
          No templates yet. Open a project's ⋮ menu in My Projects and choose “Save as template”.
        </div>
      ) : (
        <div className="template-grid">
          {items.map(item => {
            const template = toUiTemplate(item);
            return (
              <article className="template-card" key={item.id}>
                <b>{template.name}</b>
                <small>{template.type}</small>
                <p style={{ margin: "5px 0", fontSize: 12.5, lineHeight: 1.6, color: "#6c6680" }}>
                  {template.description}
                </p>
                <div className="template-stack">{template.stack.join(" · ")}</div>
                <div style={{ display: "flex", gap: 8, width: "100%", marginTop: 12 }}>
                  <button type="button" className="button primary" style={{ flex: 1 }} onClick={() => onUse(template)}>
                    Use Template <ArrowRight size={14} />
                  </button>
                  <button type="button" className="button secondary" title="Delete template" onClick={() => remove(item)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}