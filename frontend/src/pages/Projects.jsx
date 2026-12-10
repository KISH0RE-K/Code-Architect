
import { useEffect, useMemo, useState } from "react";
import {
  getProjectStatusLabel,
  getProjectStatusGroup
} from "../constants/projectStatus";
import { Link } from "react-router-dom";
import {
  Plus,
  Search,
  Code2,
  Trash2,
  X,
  AlertTriangle,
  LoaderCircle,
  LayoutGrid,
  List,
  ArrowUpDown,
  CalendarDays,
  ExternalLink,
  SlidersHorizontal,
  FolderOpen,
    MoreVertical,
  RotateCcw,
  Pin,
  BookmarkPlus,
  Pencil,
  Copy,
  RefreshCw,
  CheckCircle2,
  Clock3,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Users
} from "lucide-react";

import { useApp, isProjectOwner, isSharedWithOthers } from "../context/AppContext";
import PageSizeSelect, { usePageSize, resolvePageSize } from "../components/PageSizeSelect";
import { projectApi, templateApi } from "../services/api";


// const getStatusGroup = getProjectStatusGroup;
// const getStatusLabel = getProjectStatusLabel;

function getStatusGroup(status) {
  return getProjectStatusGroup(status);
}


function getStatusLabel(status) {

    const group = getProjectStatusGroup(status);

    const labels = {
        pending: "Pending",
        generated: "Generated",
        pushed: "Pushed",
        deployed: "Deployed",
        failed: "Failed"
    };

    return labels[group] || "Pending";
}


function getDateValue(project, fields) {
  for (const field of fields) {
    if (project?.[field]) {
      const date = new Date(project[field]);

      if (!Number.isNaN(date.getTime())) {
        return date;
      }
    }
  }

  return null;
}

function getUpdatedDate(project) {
  return getDateValue(project, [
    "updatedAt",
    "updatedOn",
    "modifiedAt",
    "modifiedOn",
    "createdAt",
    "createdOn"
  ]);
}

function getCreatedDate(project) {
  return getDateValue(project, [
    "createdAt",
    "createdOn",
    "createdDate"
  ]);
}

function formatRelativeDate(project) {
  const hasUpdatedDate = Boolean(
    project.updatedAt ||
    project.updatedOn ||
    project.modifiedAt ||
    project.modifiedOn
  );

  const date = hasUpdatedDate
    ? getUpdatedDate(project)
    : getCreatedDate(project);

  if (!date) return "Date unavailable";

  const prefix = hasUpdatedDate ? "Updated" : "Created";
  const diff = Math.max(0, Date.now() - date.getTime());

  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return `${prefix} just now`;

  if (minutes < 60) {
    return `${prefix} ${minutes} min${minutes === 1 ? "" : "s"} ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${prefix} ${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  const days = Math.floor(hours / 24);

  if (days < 7) {
    return `${prefix} ${days} day${days === 1 ? "" : "s"} ago`;
  }

  return `${prefix} ${date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  })}`;
}

function getTechnologies(project, config) {
  const value =
    project.stack ||
    project.techStack ||
    project.technologies ||
    [];

  const configured = config
    ? [
        config.frontendFramework,
        config.backendFramework,
        config.databaseType
      ].filter(Boolean)
    : [];

  let technologies = [];

  if (Array.isArray(value)) {
    technologies = value
      .map(item =>
        typeof item === "string"
          ? item
          : item?.name || item?.technology
      )
      .filter(Boolean);
  } else if (typeof value === "string") {
    technologies = value
      .split(/[,;]+/)
      .map(item => item.trim())
      .filter(Boolean);
  }

  return [...new Set([...technologies, ...configured])];
}

function unwrapProjects(response) {
  const result =
    response?.data?.data ??
    response?.data ??
    response;

  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.content)) return result.content;
  if (Array.isArray(result?.projects)) return result.projects;

  return null;
}

export default function Projects() {
  const { projects, setProjects, notify } = useApp();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [sortBy, setSortBy] = useState("updated");
  const [view, setView] = useState("grid");

  const [activeMenu, setActiveMenu] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [renamingProject, setRenamingProject] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  const [deleting, setDeleting] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState(null);
  const [duplicatingId, setDuplicatingId] = useState(null);

  const [page, setPage] = useState(1);
  const [invitations, setInvitations] = useState([]);
  const [invitationBusy, setInvitationBusy] = useState(null);
  const [pageSizeSetting, setPageSizeSetting] = usePageSize("ca_page_size_projects", 8);
  const [projectConfigs, setProjectConfigs] = useState({});

  const [trash, setTrash] = useState([]);
  const [trashLoading, setTrashLoading] = useState(false);
  const [trashBusyId, setTrashBusyId] = useState(null);

  const allProjects = Array.isArray(projects) ? projects : [];
  // In the Trash view every list below works on trashed projects.
  const safeProjects = ownerFilter === "trash" ? trash : allProjects;

  async function loadTrash() {
    setTrashLoading(true);
    try {
      const result = unwrapProjects(await projectApi.trash());
      setTrash(result || []);
    } catch (error) {
      notify(error.response?.data?.message || "Could not load trash.", "error");
    } finally {
      setTrashLoading(false);
    }
  }

  useEffect(() => {
    if (ownerFilter === "trash") loadTrash();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerFilter]);

  async function restoreProject(project) {
    setTrashBusyId(project.id);
    try {
      await projectApi.restore(project.id);
      setTrash(previous => previous.filter(item => String(item.id) !== String(project.id)));
      await refreshProjects();
      notify("Project restored.", "success");
    } catch (error) {
      notify(error.response?.data?.message || "Could not restore the project.", "error");
    } finally {
      setTrashBusyId(null);
    }
  }

  async function deleteForever(project) {
    if (!window.confirm(`Delete "${project.name}" forever? This cannot be undone.`)) return;
    setTrashBusyId(project.id);
    try {
      await projectApi.removePermanently(project.id);
      setTrash(previous => previous.filter(item => String(item.id) !== String(project.id)));
      notify("Project deleted permanently.");
    } catch (error) {
      notify(error.response?.data?.message || "Could not delete the project.", "error");
    } finally {
      setTrashBusyId(null);
    }
  }

  // Load project configurations for technology tags.
  useEffect(() => {
    let active = true;

    const missing = safeProjects.filter(
      project => project?.id && !projectConfigs[project.id]
    );

    if (!missing.length) {
      return () => {
        active = false;
      };
    }

    Promise.all(
      missing.map(async project => {
        try {
          const response = await projectApi.getConfig(project.id);

          const config =
            response?.data?.data ??
            response?.data ??
            response;

          return [project.id, config || {}];
        } catch {
          return [project.id, {}];
        }
      })
    ).then(entries => {
      if (!active) return;

      setProjectConfigs(previous => {
        const next = { ...previous };

        entries.forEach(([id, config]) => {
          next[id] = config;
        });

        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [safeProjects, projectConfigs]);

  // Search, status filter and sorting.
  const filteredProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const result = safeProjects.filter(project => {
      const projectTechnologies = getTechnologies(
        project,
        projectConfigs[project.id]
      );

      const searchable = [
        project.name || "",
        project.description || "",
        ...projectTechnologies
      ].join(" ").toLowerCase();

      const matchesQuery =
        !normalizedQuery ||
        searchable.includes(normalizedQuery);

      const matchesStatus =
        statusFilter === "all" ||
        getStatusGroup(project.status) === statusFilter;

      const matchesOwner =
        ownerFilter === "all" ||
        ownerFilter === "trash" ||
        (ownerFilter === "owned" && isProjectOwner(project)) ||
        (ownerFilter === "shared" && !isProjectOwner(project)) ||
        (ownerFilter === "shared-by-me" && isSharedWithOthers(project));

      return matchesQuery && matchesStatus && matchesOwner;
    });

    result.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      if (sortBy === "name") {
        return String(a.name || "").localeCompare(
          String(b.name || "")
        );
      }

      const dateA = (
        sortBy === "created-new"
          ? getCreatedDate(a)
          : sortBy === "created-old"
            ? getCreatedDate(a)
            : getUpdatedDate(a)
      )?.getTime() || 0;

      const dateB = (
        sortBy === "created-new"
          ? getCreatedDate(b)
          : sortBy === "created-old"
            ? getCreatedDate(b)
            : getUpdatedDate(b)
      )?.getTime() || 0;

      return sortBy === "created-old"
        ? dateA - dateB
        : dateB - dateA;
    });

    return result;
  }, [
    safeProjects,
    projectConfigs,
    query,
    statusFilter,
    ownerFilter,
    sortBy
  ]);

  const PAGE_SIZE = resolvePageSize(pageSizeSetting, filteredProjects.length);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProjects.length / PAGE_SIZE)
  );

  const currentPage = Math.min(page, totalPages);

  const visibleProjects = filteredProjects.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
    setOwnerFilter("all");
    setPage(1);
  }

  async function refreshProjects() {
    const response = await projectApi.list();
    const latest = unwrapProjects(response);

    if (latest) {
      setProjects(latest);
    }
  }

  async function loadInvitations() {
    try {
      const result = unwrapProjects(await projectApi.invitations());
      setInvitations(result || []);
    } catch {
      setInvitations([]);
    }
  }

  async function respondInvitation(invitation, accept) {
    setInvitationBusy(invitation.projectId);
    try {
      if (accept) await projectApi.acceptInvitation(invitation.projectId);
      else await projectApi.declineInvitation(invitation.projectId);
      setInvitations(previous => previous.filter(item => item.projectId !== invitation.projectId));
      if (accept) await refreshProjects();
      notify(accept ? "Invitation accepted." : "Invitation declined.", "success");
    } catch (error) {
      notify(error.response?.data?.message || "Could not answer the invitation.", "error");
    } finally {
      setInvitationBusy(null);
    }
  }

  async function togglePin(project) {
    const next = !project.pinned;
    const apply = value => setProjects(previous =>
      previous.map(item =>
        String(item.id) === String(project.id) ? { ...item, pinned: value } : item
      )
    );
    apply(next);
    try {
      if (next) await projectApi.pin(project.id);
      else await projectApi.unpin(project.id);
    } catch (error) {
      apply(!next);
      notify(error.response?.data?.message || "Could not update the pin.", "error");
    }
  }

  async function saveAsTemplate(project) {
    setActiveMenu(null);
    try {
      await templateApi.saveFromProject(project.id, { name: project.name });
      notify("Saved as template. Find it under Templates → My templates.", "success");
    } catch (error) {
      notify(error.response?.data?.message || "Could not save the template.", "error");
    }
  }

  // Pick up projects shared with this user (or role changes) since login.
  useEffect(() => {
    refreshProjects().catch(() => {});
    loadInvitations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Delete project.
  async function confirmDelete() {
    if (!pendingDelete) return;

    setDeleting(true);

    try {
      await projectApi.remove(pendingDelete.id);

      setProjects(previous =>
        previous.filter(
          project =>
            String(project.id) !== String(pendingDelete.id)
        )
      );

      setProjectConfigs(previous => {
        const next = { ...previous };
        delete next[pendingDelete.id];
        return next;
      });

      notify("Moved to trash.");
      setPendingDelete(null);
    } catch (error) {
      notify(
        error.response?.data?.message ||
        "Could not delete project."
      );
    } finally {
      setDeleting(false);
    }
  }

  // Rename project.
  async function saveRename() {
    const name = renameValue.trim();

    if (!renamingProject || !name) {
      notify("Enter a project name.");
      return;
    }

    setRenaming(true);

    try {
      await projectApi.update(renamingProject.id, {
        name,
        description: renamingProject.description || ""
      });

      setProjects(previous =>
        previous.map(project =>
          String(project.id) === String(renamingProject.id)
            ? { ...project, name }
            : project
        )
      );

      notify("Project renamed successfully.");
      setRenamingProject(null);
    } catch (error) {
      notify(
        error.response?.data?.message ||
        "Could not rename project."
      );
    } finally {
      setRenaming(false);
    }
  }

  // Duplicate project with its configuration and generated workspace files.
  async function duplicateProject(project) {
    setActiveMenu(null);
    setDuplicatingId(project.id);

    try {
      const response = await projectApi.duplicate(project.id);
      const duplicate =
        response?.data?.data ?? response?.data ?? response;

      if (!duplicate?.id) {
        throw new Error("The duplicated project was not returned by the server.");
      }

      setProjects(previous => [duplicate, ...previous]);

      // Load the copied configuration so its technology tags appear immediately.
      try {
        const configResponse = await projectApi.getConfig(duplicate.id);
        const config =
          configResponse?.data?.data ??
          configResponse?.data ??
          configResponse;
        setProjectConfigs(previous => ({
          ...previous,
          [duplicate.id]: config
        }));
      } catch {
        // A project without a saved configuration is still duplicated correctly.
      }

      setPage(1);
      notify("Project duplicated successfully.");
    } catch (error) {
      notify(
        error.response?.data?.message ||
        error.message ||
        "Could not duplicate project."
      );
    } finally {
      setDuplicatingId(null);
    }
  }

  // Regenerate failed project.
  async function regenerateProject(project) {
    setActiveMenu(null);
    setRegeneratingId(project.id);

    try {
      await projectApi.generate(project.id);
      await refreshProjects();

      notify("Project regeneration started.");
    } catch (error) {
      notify(
        error.response?.data?.message ||
        "Could not regenerate project."
      );
    } finally {
      setRegeneratingId(null);
    }
  }

  function openRename(project) {
    setActiveMenu(null);
    setRenameValue(project.name || "");
    setRenamingProject(project);
  }

  function closeDeleteDialog() {
    if (!deleting) {
      setPendingDelete(null);
    }
  }

  return (
    <div
      className="my-projects-page"
      onClick={() => activeMenu && setActiveMenu(null)}
    >
      {/* Page Header */}
      <div className="mp-page-header">
        <div>
          <span className="mp-eyebrow">CODE ARCHITECT</span>
          <h1>My Projects</h1>
          <p>
            Manage your generated applications and continue building.
          </p>
        </div>

        <Link
          className="button primary mp-new-project"
          to="/create-project"
        >
          <Plus size={17} />
          New Project
        </Link>
      </div>

      {invitations.length > 0 && (
        <section className="mp-invitations" aria-label="Pending invitations">
          <b>Invitations</b>
          {invitations.map(invitation => (
            <div className="mp-invitation" key={invitation.projectId}>
              <span>
                <strong>{invitation.invitedBy || "Someone"}</strong> invited you to{" "}
                <strong>{invitation.projectName}</strong> as {invitation.role === "EDITOR" ? "an Editor" : "a Viewer"}.
              </span>
              <div>
                <button
                  type="button"
                  className="button primary small"
                  disabled={invitationBusy === invitation.projectId}
                  onClick={() => respondInvitation(invitation, true)}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="button secondary small"
                  disabled={invitationBusy === invitation.projectId}
                  onClick={() => respondInvitation(invitation, false)}
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Search and Filters */}
      <section className="mp-toolbar" aria-label="Project filters">
        <label className="mp-search">
          <Search size={17} />

          <input
            type="search"
            value={query}
            onChange={event =>
              updateFilter(setQuery, event.target.value)
            }
            placeholder="Search projects by name or description..."
            aria-label="Search projects"
          />

          {query && (
            <button
              type="button"
              onClick={() => updateFilter(setQuery, "")}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </label>

        <label className="mp-select-wrap">
          <SlidersHorizontal size={15} />

          <select
            value={statusFilter}
            onChange={event =>
              updateFilter(setStatusFilter, event.target.value)
            }
            aria-label="Filter by status"
          >
            
<option value="all">All Status</option>
<option value="pending">Pending</option>
<option value="generated">Generated</option>
<option value="pushed">Pushed</option>
<option value="deployed">Deployed</option>
<option value="failed">Failed</option>

          </select>
        </label>

        <label className="mp-select-wrap mp-owner-select">
          <Users size={15} />

          <select
            value={ownerFilter}
            onChange={event =>
              updateFilter(setOwnerFilter, event.target.value)
            }
            aria-label="Filter by ownership"
          >
            <option value="all">All Projects</option>
            <option value="owned">My Projects</option>
            <option value="shared">Shared with Me</option>
            <option value="shared-by-me">Shared with Others</option>
            <option value="trash">Trash</option>
          </select>
        </label>

        <label className="mp-select-wrap mp-sort-select">
          <ArrowUpDown size={15} />

          <select
            value={sortBy}
            onChange={event =>
              updateFilter(setSortBy, event.target.value)
            }
            aria-label="Sort projects"
          >
            <option value="updated">Recently Updated</option>
            <option value="created-new">Newest First</option>
            <option value="created-old">Oldest First</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </label>

        <PageSizeSelect
          value={pageSizeSetting}
          onChange={value => { setPageSizeSetting(value); setPage(1); }}
        />

        <div
          className="mp-view-toggle"
          role="group"
          aria-label="Project view"
        >
          <button
            type="button"
            className={view === "grid" ? "active" : ""}
            onClick={() => setView("grid")}
            aria-label="Grid view"
            aria-pressed={view === "grid"}
          >
            <LayoutGrid size={17} />
          </button>

          <button
            type="button"
            className={view === "list" ? "active" : ""}
            onClick={() => setView("list")}
            aria-label="List view"
            aria-pressed={view === "list"}
          >
            <List size={18} />
          </button>
        </div>
      </section>

      {/* Results Count */}
      <div className="mp-results-line">
        <span>
          {filteredProjects.length}{" "}
          {filteredProjects.length === 1 ? "project" : "projects"}
        </span>

        {(query || statusFilter !== "all" || ownerFilter !== "all") && (
          <button type="button" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      {/* Project Cards */}
      {ownerFilter === "trash" ? (
        trashLoading ? (
          <p className="mp-trash-note">Loading trash…</p>
        ) : visibleProjects.length === 0 ? (
          <section className="mp-empty-state">
            <span className="mp-empty-icon"><Trash2 size={30} /></span>
            <h2>Trash is empty</h2>
            <p>Deleted projects stay here for 30 days before they are removed permanently.</p>
          </section>
        ) : (
          <section className="mp-project-grid" aria-label="Trash">
            {visibleProjects.map(project => (
              <article className="mp-project-card" key={project.id}>
                <div className="mp-card-content">
                  <button
                  type="button"
                  className={`mp-pin ${project.pinned ? "on" : ""}`}
                  onClick={() => togglePin(project)}
                  aria-pressed={Boolean(project.pinned)}
                  title={project.pinned ? "Unpin" : "Pin to top"}
                >
                  <Pin size={15} />
                </button>
                <h3 title={project.name}>{project.name || "Untitled Project"}</h3>
                  <p>{project.description || "No project description provided."}</p>
                  <p className="mp-trash-note">
                    Deleted {project.deletedAt || ""} · removed permanently in {project.daysLeft ?? 30} day(s)
                  </p>
                </div>
                <div className="mp-card-footer">
                  <div className="mp-card-actions">
                    <button
                      type="button"
                      className="button secondary"
                      disabled={trashBusyId === project.id}
                      onClick={() => restoreProject(project)}
                    >
                      <RotateCcw size={14} /> Restore
                    </button>
                    <button
                      type="button"
                      className="mp-confirm-delete"
                      disabled={trashBusyId === project.id}
                      onClick={() => deleteForever(project)}
                    >
                      <Trash2 size={14} /> Delete forever
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )
      ) : visibleProjects.length > 0 ? (
        <section
          className={`mp-project-grid ${
            view === "list" ? "mp-list-view" : ""
          }`}
          aria-label="Your projects"
        >
          {visibleProjects.map(project => {
            const group = getStatusGroup(project.status);

            const projectTechnologies = getTechnologies(
              project,
              projectConfigs[project.id]
            );

            const menuOpen =
              String(activeMenu) === String(project.id);

            return (
              <article
                className="mp-project-card"
                key={project.id}
              >
                {/* Project Card Header */}
                <div className="mp-card-top">
                  <div className="mp-card-identity">
                    <span className="mp-project-icon">
                      <Code2 size={22} />
                    </span>

 

                    <span className="mp-date">
                      <CalendarDays size={14} />
                      {formatRelativeDate(project)}
                    </span>
                  </div>

                  
<span className={`mp-status mp-status-${group}`}>

    {["generated", "pushed", "deployed"].includes(group) && (
        <CheckCircle2 size={13} />
    )}

    {group === "pending" && (
        <Clock3 size={13} />
    )}

    {group === "failed" && (
        <XCircle size={13} />
    )}

    {getStatusLabel(project.status)}

</span>

                </div>

                {/* Project Information */}
                <div className="mp-card-content">
                  <h3 title={project.name}>
                    {project.name || "Untitled Project"}
                    {!isProjectOwner(project) && (
                      <span
                        className="mp-shared-badge"
                        title={project.ownerEmail || ""}
                      >
                        Shared · {project.role === "EDITOR" ? "Editor" : "Viewer"}
                        {project.ownerName ? ` · by ${project.ownerName}` : ""}
                      </span>
                    )}
                    {isSharedWithOthers(project) && (
                      <span className="mp-shared-badge outgoing">
                        Shared with {project.collaboratorCount}
                      </span>
                    )}
                  </h3>

                  <p>
                    {project.description ||
                      "No project description provided."}
                  </p>

                  {projectTechnologies.length > 0 && (
                    <div className="mp-tech-tags">
                      {projectTechnologies
                        .slice(0, 3)
                        .map(technology => (
                          <span key={technology}>
                            {technology}
                          </span>
                        ))}

                      {projectTechnologies.length > 3 && (
                        <span>
                          +{projectTechnologies.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Project Card Footer */}
                <div className="mp-card-footer">
                  <div className="mp-card-actions">

                    {(group !== "failed" || !isProjectOwner(project)) && (
                      <Link
                        to={`/projects/${project.id}`}
                        className="mp-manage-project"
                      >
                        Manage Project
                      </Link>
                    )}

                    {group === "failed" ? (
                      isProjectOwner(project) ? (
                        <button
                          type="button"
                          className="mp-regenerate-link"
                          onClick={() => regenerateProject(project)}
                          disabled={regeneratingId === project.id}
                        >
                          {regeneratingId === project.id ? (
                            <LoaderCircle size={14} className="spin" />
                          ) : (
                            <RefreshCw size={14} />
                          )}
                          Regenerate
                        </button>
                      ) : null
                    ) : (
                      <Link
                        to={`/projects/${project.id}/workspace`}
                        className="mp-open-workspace"
                      >
                        Open Workspace
                        <ExternalLink size={14} />
                      </Link>
                    )}

                    {/* Three-dot Menu (owner only: rename/duplicate/delete use owner rights) */}
                    {isProjectOwner(project) && <div
                      className="mp-menu-wrap"
                      onClick={event => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="mp-menu-trigger"
                        onClick={() =>
                          setActiveMenu(menuOpen ? null : project.id)
                        }
                        aria-label={`Actions for ${project.name || "project"}`}
                        aria-expanded={menuOpen}
                      >
                        <MoreVertical size={18} />
                      </button>

                      {menuOpen && (
                        <div className="mp-action-menu" role="menu">
                          {/* <Link
                            role="menuitem"
                            to={`/projects/${project.id}/workspace`}
                            onClick={() => setActiveMenu(null)}
                          >
                            <FolderOpen size={15} />
                            Open Workspace
                          </Link> */}

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => openRename(project)}
                          >
                            <Pencil size={15} />
                            Rename
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => duplicateProject(project)}
                            disabled={duplicatingId === project.id}
                          >
                            {duplicatingId === project.id ? (
                              <LoaderCircle size={15} className="spin" />
                            ) : (
                              <Copy size={15} />
                            )}
                            {duplicatingId === project.id ? "Duplicating..." : "Duplicate"}
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => saveAsTemplate(project)}
                          >
                            <BookmarkPlus size={15} />
                            Save as template
                          </button>

                          {group === "failed" && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => regenerateProject(project)}
                              disabled={regeneratingId === project.id}
                            >
                              <RefreshCw size={15} />
                              Regenerate
                            </button>
                          )}

                          <button
                            type="button"
                            role="menuitem"
                            className="mp-menu-danger"
                            onClick={() => {
                              setActiveMenu(null);
                              setPendingDelete(project);
                            }}
                          >
                            <Trash2 size={15} />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className="mp-empty-state">
          <span className="mp-empty-icon">
            <FolderOpen size={30} />
          </span>

          <h2>
            {safeProjects.length === 0
              ? "No projects yet"
              : "No matching projects"}
          </h2>

          <p>
            {safeProjects.length === 0
              ? "Create your first project and it will appear here."
              : "Try a different search term or clear your filters."}
          </p>

          {safeProjects.length === 0 ? (
            <Link
              className="button primary"
              to="/create-project"
            >
              <Plus size={16} />
              Create Project
            </Link>
          ) : (
            <button
              className="button secondary"
              type="button"
              onClick={clearFilters}
            >
              Clear Filters
            </button>
          )}
        </section>
      )}

      {/* Pagination */}
      {filteredProjects.length > PAGE_SIZE && (
        <div className="mp-pagination">
          <span>
            Showing{" "}
            {(currentPage - 1) * PAGE_SIZE + 1}–
            {Math.min(
              currentPage * PAGE_SIZE,
              filteredProjects.length
            )}{" "}
            of {filteredProjects.length}
          </span>

          <div>
            <button
              type="button"
              onClick={() =>
                setPage(value => Math.max(1, value - 1))
              }
              disabled={currentPage === 1}
              aria-label="Previous page"
            >
              <ChevronLeft size={17} />
            </button>

            <span>
              Page {currentPage} of {totalPages}
            </span>

            <button
              type="button"
              onClick={() =>
                setPage(value =>
                  Math.min(totalPages, value + 1)
                )
              }
              disabled={currentPage === totalPages}
              aria-label="Next page"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      )}

      {/* Rename Dialog */}
      {renamingProject && (
        <div
          className="mp-dialog-backdrop"
          onMouseDown={event => {
            if (
              event.target === event.currentTarget &&
              !renaming
            ) {
              setRenamingProject(null);
            }
          }}
        >
          <form
            className="mp-dialog"
            onSubmit={event => {
              event.preventDefault();
              saveRename();
            }}
          >
            <div className="mp-dialog-heading">
              <span className="mp-dialog-icon">
                <Pencil size={21} />
              </span>

              <button
                type="button"
                onClick={() =>
                  !renaming && setRenamingProject(null)
                }
                disabled={renaming}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </div>

            <h2>Rename Project</h2>

            <p>
              Choose a new name for{" "}
              <strong>{renamingProject.name}</strong>.
            </p>

            <label
              className="mp-field-label"
              htmlFor="mp-project-name"
            >
              Project name
            </label>

            <input
              id="mp-project-name"
              className="mp-dialog-input"
              value={renameValue}
              onChange={event =>
                setRenameValue(event.target.value)
              }
              maxLength={120}
              autoFocus
            />

            <div className="mp-dialog-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setRenamingProject(null)}
                disabled={renaming}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="button primary"
                disabled={renaming || !renameValue.trim()}
              >
                {renaming ? (
                  <>
                    <LoaderCircle size={15} className="spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {pendingDelete && (
        <div
          className="mp-dialog-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              closeDeleteDialog();
            }
          }}
        >
          <div
            className="mp-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="mp-delete-title"
            aria-describedby="mp-delete-description"
          >
            <div className="mp-dialog-heading">
              <span className="mp-dialog-warning">
                <AlertTriangle size={23} />
              </span>

              <button
                type="button"
                onClick={closeDeleteDialog}
                disabled={deleting}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </div>

            <h2 id="mp-delete-title">
              Move to Trash?
            </h2>

           <p id="mp-delete-description">
              <strong>{pendingDelete.name || "this project"}</strong>{" "}
              will be moved to trash and removed permanently after 30 days.
              Collaborators lose access while it is in trash. You can restore it any time before then.
            </p>

            <div className="mp-dialog-actions">
              <button
                type="button"
                className="button secondary"
                onClick={closeDeleteDialog}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                type="button"
                className="mp-confirm-delete"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? (
                  <>
                    <LoaderCircle
                      size={15}
                      className="spin"
                    />
                    Moving....
                  </>
                ) : (
                  <>
                    <Trash2 size={15} />
                    Move to Trash
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Styles */}
      <style>{`
        .my-projects-page {
          width: 100%;
          min-width: 0;
          color: var(--text, #25243a);
        }

        .mp-page-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 20px;
          margin: 4px 0 25px;
        }

        .mp-eyebrow {
          display: block;
          color: #8b5cf6;
          font-size: 13px;
          font-weight: 800;
          letter-spacing: 1.5px;
          margin-bottom: 6px;
        }

        .mp-page-header h1 {
          margin: 0;
          font-size: 28px;
          line-height: 1.2;
          font-weight: 750;
        }

        .mp-page-header p {
          margin: 7px 0 0;
          color: var(--muted, #8b8999);
          font-size: 14.5px;
        }

        .mp-new-project {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          white-space: nowrap;
        }

        .mp-toolbar {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 10px;
          margin-bottom: 13px;
        }

        .mp-search {
          height: 43px;
          flex: 1 1 260px;
          min-width: 210px;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 0 13px;
          border: 1px solid var(--border, #e8e6ef);
          border-radius: 10px;
          background: var(--panel, #fff);
          color: #9995a6;
        }

        .mp-search:focus-within {
          border-color: #a78bfa;
          box-shadow: 0 0 0 3px rgba(124,58,237,.08);
        }

        .mp-search input {
          width: 100%;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          color: var(--text, #25243a);
          font: inherit;
          font-size: 14px;
        }

        .mp-search button {
          border: 0;
          background: transparent;
          color: #8b8999;
          cursor: pointer;
          display: grid;
          place-items: center;
        }

        .mp-select-wrap {
          height: 43px;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 0 10px;
          border: 1px solid var(--border, #e8e6ef);
          border-radius: 10px;
          background: var(--panel, #fff);
          color: #858394;
        }

        .mp-select-wrap select {
          max-width: 165px;
          border: 0;
          outline: 0;
          background: transparent;
          color: var(--text, #333145);
          font: inherit;
          font-size: 14px;
          cursor: pointer;
        }

        .mp-view-toggle {
          display: flex;
          gap: 3px;
          padding: 3px;
          border: 1px solid var(--border, #e8e6ef);
          border-radius: 10px;
          background: var(--panel, #fff);
        }

        .mp-view-toggle button {
          width: 34px;
          height: 34px;
          display: grid;
          place-items: center;
          border: 0;
          border-radius: 7px;
          background: transparent;
          color: #858394;
          cursor: pointer;
        }

        .mp-view-toggle button.active {
          background: #f0eaff;
          color: #7c3aed;
        }

        .mp-results-line {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin: 0 1px 13px;
          color: var(--muted, #898696);
          font-size: 14px;
        }

        .mp-results-line button {
          border: 0;
          background: transparent;
          color: #7c3aed;
          font: inherit;
          font-weight: 650;
          cursor: pointer;
        }

        .mp-project-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 15px;
        }

        .mp-project-card {
          min-width: 0;
          display: flex;
          flex-direction: column;
          padding: 17px;
          border: 1px solid var(--border, #eae8f0);
          border-radius: 13px;
          background: var(--panel, #fff);
          transition: border-color .18s ease,
            transform .18s ease,
            box-shadow .18s ease;
        }

        .mp-project-card:hover {
          border-color: #c4b5fd;
          transform: translateY(-2px);
          box-shadow: 0 9px 24px rgba(44,24,90,.06);
        }

        .mp-card-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin-bottom: 13px;
        }

        .mp-card-identity {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }

        .mp-project-icon {
          width: 42px;
          height: 42px;
          display: grid;
          place-items: center;
          flex: 0 0 42px;
          border-radius: 11px;
          background: #f1eaff;
          color: #7c3aed;
        }

        .mp-date {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: var(--muted, #8b8999);
          font-size: 13px;
          white-space: nowrap;
        }

        .mp-status {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 9px;
          border-radius: 20px;
          font-size: 13px;
          font-weight: 750;
          white-space: nowrap;
        }

        .mp-status-ready {
          background: #e8f9ef;
          color: #168348;
        }

        .mp-status-progress {
          background: #fff5df;
          color: #ad7411;
        }

        .mp-status-failed {
          background: #fff0f0;
          color: #c63d3d;
        }

        .mp-status-other {
          background: #f1eff6;
          color: #716d7e;
        }

        .mp-card-content {
          flex: 1;
          min-width: 0;
        }

        .mp-card-content h3 {
          overflow: hidden;
          margin: 0 0 7px;
          color: var(--text, #25243a);
          font-size: 15px;
          font-weight: 750;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .mp-card-content p {
          display: -webkit-box;
          overflow: hidden;
          min-height: 48px;
          margin: 0;
          color: var(--muted, #858394);
          font-size: 13.5px;
          line-height: 1.55;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 3;
        }

        .mp-tech-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 12px;
        }

        .mp-tech-tags span {
          padding: 4px 8px;
          border-radius: 20px;
          background: #f3f1f8;
          color: #625d70;
          font-size: 13px;
          font-weight: 650;
        }

        /* Project Card Footer */

        .mp-card-footer {
          display: flex;
          align-items: center;
          gap: 7px;
          padding-top: 13px;
          margin-top: 15px;
          border-top: 1px solid var(--border, #eeecf2);
        }

        .mp-card-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          min-width: 0;
        }

        .mp-manage-project,
        .mp-open-workspace {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          flex: 1 1 0;
          min-width: 0;
          min-height: 38px;
          padding: 7px 9px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
          white-space: nowrap;
          cursor: pointer;
        }

        .mp-manage-project {
          border: 1px solid #7134d5;
          background: #fff;
          color: #7134d5;
          transition: background .2s ease, color .2s ease;
        }

        .mp-manage-project:hover {
          background: #f4efff;
        }

        .mp-open-workspace,
        .mp-regenerate-link {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 0;
          border: 0;
          background: transparent;
          color: #7134d5;
          font: inherit;
          font-size: 13px;
          font-weight: 750;
          text-decoration: none;
          white-space: nowrap;
          cursor: pointer;
        }

        .mp-open-workspace {
          justify-content: center;
          flex: 1 1 0;
          min-width: 0;
          min-height: 38px;
          padding: 7px 9px;
          border: 1px solid #7134d5;
          border-radius: 8px;
          background: #7134d5;
          color: #fff;
        }

        .mp-open-workspace:hover {
          border-color: #5721b5;
          background: #5721b5;
          color: #fff;
        }

        .mp-regenerate-link:hover {
          color: #5721b5;
        }

        .mp-regenerate-link:disabled {
          opacity: .6;
          cursor: wait;
        }

        .mp-trash-note { color: #8b85a0; font-size: 12px; margin: 6px 0 0; }

        .mp-pin { float: right; border: 0; background: transparent; cursor: pointer; color: #b3aec7; padding: 2px; }
        .mp-pin.on { color: #6d4aff; }
        .mp-pin.on svg { fill: currentColor; }

        /* Three-dot menu */

        .mp-menu-wrap {
          position: relative;
          flex: 0 0 30px;
        }

        .mp-menu-trigger {
          width: 30px;
          height: 38px;
          display: grid;
          place-items: center;
          border: 1px solid transparent;
          border-radius: 8px;
          background: transparent;
          color: #898596;
          cursor: pointer;
        }

        .mp-menu-trigger:hover,
        .mp-menu-trigger[aria-expanded="true"] {
          background: #f4efff;
          color: #7134d5;
        }

        .mp-action-menu {
          position: absolute;
          z-index: 20;
          right: 0;
          bottom: calc(100% + 7px);
          width: 176px;
          padding: 5px;
          border: 1px solid var(--border, #e9e6f0);
          border-radius: 10px;
          background: var(--panel, #fff);
          box-shadow: 0 12px 30px rgba(30,20,60,.13);
        }

        .mp-action-menu a,
        .mp-action-menu button {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 9px 10px;
          border: 0;
          border-radius: 7px;
          background: transparent;
          color: var(--text, #333145);
          font: inherit;
          font-size: 14px;
          text-align: left;
          text-decoration: none;
          cursor: pointer;
        }

        .mp-action-menu a:hover,
        .mp-action-menu button:hover {
          background: #f5f1ff;
          color: #7134d5;
        }

        .mp-action-menu button:disabled {
          opacity: .6;
          cursor: wait;
        }

        .mp-action-menu .mp-menu-danger {
          color: #dc2626;
        }

        .mp-action-menu .mp-menu-danger:hover {
          background: #fff1f1;
          color: #b91c1c;
        }

        /* List View */

        .mp-list-view {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }

        .mp-list-view .mp-project-card {
          flex-direction: row;
          align-items: center;
          gap: 15px;
          padding: 13px 16px;
        }

        .mp-list-view .mp-card-top {
          flex: 0 0 auto;
          margin: 0;
        }

        .mp-list-view .mp-project-icon {
          width: 38px;
          height: 38px;
          flex-basis: 38px;
        }

        .mp-list-view .mp-card-content {
          flex: 1;
          min-width: 0;
        }

        .mp-list-view .mp-card-content p {
          min-height: 0;
          -webkit-line-clamp: 1;
        }

        .mp-list-view .mp-tech-tags {
          margin-top: 7px;
        }

        .mp-list-view .mp-card-footer {
          flex: 0 0 300px;
          padding: 0;
          margin: 0;
          border: 0;
        }

        .mp-list-view .mp-card-actions {
          gap: 6px;
        }

        .mp-list-view .mp-manage-project,
        .mp-list-view .mp-open-workspace {
          font-size: 13px;
          padding: 6px;
        }

        /* Empty State */

        .mp-empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          min-height: 290px;
          padding: 35px 20px;
          border: 1px dashed var(--border, #dedbe8);
          border-radius: 14px;
          background: var(--panel, #fff);
          text-align: center;
        }

        .mp-empty-icon {
          width: 58px;
          height: 58px;
          display: grid;
          place-items: center;
          border-radius: 17px;
          background: #f1eaff;
          color: #7c3aed;
        }

        .mp-empty-state h2 {
          margin: 16px 0 6px;
          font-size: 18px;
        }

        .mp-empty-state p {
          margin: 0 0 17px;
          color: var(--muted, #858394);
          font-size: 14.5px;
        }

        .mp-empty-state .button {
          display: inline-flex;
          align-items: center;
          gap: 7px;
        }

        /* Pagination */

        .mp-pagination {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 18px 2px 4px;
          color: var(--muted, #858394);
          font-size: 14px;
        }

        .mp-pagination div {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .mp-pagination button {
          width: 32px;
          height: 32px;
          display: grid;
          place-items: center;
          border: 1px solid var(--border, #e8e6ef);
          border-radius: 8px;
          background: var(--panel, #fff);
          color: var(--text, #333145);
          cursor: pointer;
        }

        .mp-pagination button:disabled {
          opacity: .4;
          cursor: not-allowed;
        }

        /* Dialogs */

        .mp-dialog-backdrop {
          position: fixed;
          inset: 0;
          z-index: 9999;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          background: rgba(15,15,30,.55);
          backdrop-filter: blur(4px);
        }

        .mp-dialog {
          width: 100%;
          max-width: 430px;
          padding: 25px;
          border: 1px solid var(--border, #eae8f0);
          border-radius: 16px;
          background: var(--panel, #fff);
          box-shadow: 0 20px 60px rgba(0,0,0,.2);
          animation: mpDialogIn .18s ease;
        }

        .mp-dialog-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 17px;
        }

        .mp-dialog-icon,
        .mp-dialog-warning {
          width: 47px;
          height: 47px;
          display: grid;
          place-items: center;
          border-radius: 13px;
          background: #f1eaff;
          color: #7c3aed;
        }

        .mp-dialog-warning {
          background: #fff0f0;
          color: #dc2626;
        }

        .mp-dialog-heading button {
          border: 0;
          background: transparent;
          color: var(--muted, #777);
          cursor: pointer;
        }

        .mp-dialog h2 {
          margin: 0 0 9px;
          font-size: 20px;
          color: var(--text, #202033);
        }

        .mp-dialog p {
          margin: 0;
          color: var(--muted, #777);
          font-size: 14.5px;
          line-height: 1.7;
        }

        .mp-dialog p strong {
          color: var(--text, #202033);
        }

        .mp-field-label {
          display: block;
          margin: 18px 0 7px;
          color: var(--text, #333145);
          font-size: 14px;
          font-weight: 650;
        }

        .mp-dialog-input {
          width: 100%;
          box-sizing: border-box;
          padding: 11px 12px;
          border: 1px solid var(--border, #e8e6ef);
          border-radius: 9px;
          outline: none;
          background: var(--panel, #fff);
          color: var(--text, #25243a);
          font: inherit;
          font-size: 14.5px;
        }

        .mp-dialog-input:focus {
          border-color: #a78bfa;
          box-shadow: 0 0 0 3px rgba(124,58,237,.08);
        }

        .mp-dialog-actions {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          margin-top: 24px;
        }

        .mp-dialog-actions .button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
        }

        .mp-confirm-delete {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 10px 15px;
          border: 0;
          border-radius: 9px;
          background: #dc2626;
          color: white;
          font-size: 14.5px;
          font-weight: 650;
          cursor: pointer;
        }

        .mp-confirm-delete:disabled {
          opacity: .7;
          cursor: not-allowed;
        }

        .spin {
          animation: mpSpin 1s linear infinite;
        }

        @keyframes mpSpin {
          to {
            transform: rotate(360deg);
          }
        }

        @keyframes mpDialogIn {
          from {
            opacity: 0;
            transform: translateY(8px) scale(.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        /* Responsive */

        @media (max-width: 1250px) {
          .mp-project-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .mp-toolbar {
            align-items: stretch;
          }

          .mp-search {
            flex-basis: 100%;
          }
        }

        @media (max-width: 900px) {
          .mp-list-view .mp-project-card {
            flex-wrap: wrap;
          }

          .mp-list-view .mp-card-footer {
            flex: 1 1 100%;
            width: 100%;
          }
        }

        @media (max-width: 760px) {
          .mp-page-header {
            align-items: flex-start;
            flex-direction: column;
          }

          .mp-project-grid {
            grid-template-columns: 1fr;
          }

          .mp-toolbar {
            display: grid;
            grid-template-columns: 1fr 1fr;
          }

          .mp-search {
            grid-column: 1 / -1;
            min-width: 0;
          }

          .mp-select-wrap {
            min-width: 0;
          }

          .mp-select-wrap select {
            max-width: none;
            width: 100%;
          }

          .mp-view-toggle {
            justify-self: end;
          }

          .mp-list-view .mp-project-card {
            display: flex;
            flex-wrap: wrap;
          }

          .mp-list-view .mp-card-content {
            flex-basis: calc(100% - 60px);
          }

          .mp-list-view .mp-card-footer {
            flex: 1 1 100%;
            width: 100%;
          }
        }

        @media (max-width: 420px) {
          .mp-toolbar {
            grid-template-columns: 1fr;
          }

          .mp-search {
            grid-column: auto;
          }

          .mp-view-toggle {
            justify-self: start;
          }

          .mp-card-footer {
            align-items: center;
          }

          .mp-card-actions {
            gap: 5px;
          }

          .mp-manage-project,
          .mp-open-workspace {
            font-size: 13px;
            padding: 6px;
          }

          .mp-date {
            font-size: 12px;
          }
        }
      `}</style>
    </div>
  );
}
