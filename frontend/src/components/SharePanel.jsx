import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Users, UserPlus, Trash2, LogOut, Loader2, Crown } from "lucide-react";
import { useApp, isProjectOwner } from "../context/AppContext";
import { projectApi } from "../services/api";

const unwrap = response => response?.data?.data ?? response?.data ?? response;
const errorOf = (error, fallback) => error.response?.data?.message || fallback;

export default function SharePanel({ project }) {
  const { notify, setProjects, reloadProjects } = useApp();
  const navigate = useNavigate();
  const isOwner = isProjectOwner(project);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("EDITOR");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = unwrap(await projectApi.members(project.id));
      setMembers(Array.isArray(result) ? result : []);
    } catch (error) {
      notify(errorOf(error, "Unable to load collaborators."), "error");
    } finally {
      setLoading(false);
    }
  }, [project.id, notify]);

  useEffect(() => { load(); }, [load]);

  async function invite(event) {
    event.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      setMembers(unwrap(await projectApi.inviteMember(project.id, { email: email.trim(), role })) || []);
      setEmail("");
      notify("Project shared.", "success");
      reloadProjects();
    } catch (error) {
      notify(errorOf(error, "Unable to share the project."), "error");
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(member, nextRole) {
    try {
      setMembers(unwrap(await projectApi.changeMemberRole(project.id, member.userId, nextRole)) || []);
      notify(`${member.name || member.email} is now ${nextRole.toLowerCase()}.`, "success");
    } catch (error) {
      notify(errorOf(error, "Unable to change the role."), "error");
    }
  }

  async function makeOwner(member) {
    const label = member.name || member.email;
    if (!window.confirm(
      `Make ${label} the owner of "${project.name}"?\n\n` +
      "GitHub, Vercel and Render connections will be disconnected because they belong to your accounts. " +
      "You will become an Editor."
    )) return;
    try {
      setMembers(unwrap(await projectApi.transferOwnership(project.id, member.userId)) || []);
      notify("Ownership transferred. You are now an editor.", "success");
      await reloadProjects();
    } catch (error) {
      notify(errorOf(error, "Unable to transfer ownership."), "error");
    }
  }

  async function remove(member) {
    const leaving = member.you;
    if (!window.confirm(leaving ? `Leave "${project.name}"? You will lose access.` : `Remove ${member.email} from this project?`)) return;
    try {
      await projectApi.removeMember(project.id, member.userId);
      if (leaving) {
        setProjects(current => current.filter(item => String(item.id) !== String(project.id)));
        notify("You left the project.", "success");
        navigate("/projects");
        reloadProjects();
        return;
      }
      setMembers(current => current.filter(item => item.userId !== member.userId));
      notify("Collaborator removed.", "success");
      reloadProjects();
    } catch (error) {
      notify(errorOf(error, "Unable to remove the collaborator."), "error");
    }
  }

  return (
    <section className="panel share-panel">
      <div className="share-head">
        <h3><Users size={17} /> Team access</h3>
        <small>Editors can edit files and use the AI assistant. Viewers are read-only. GitHub and Vercel stay with the owner.</small>
      </div>

      {isOwner && (
        <form className="share-invite" onSubmit={invite}>
          <input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="Teammate's email" />
          <select value={role} onChange={event => setRole(event.target.value)} aria-label="Role">
            <option value="EDITOR">Editor</option>
            <option value="VIEWER">Viewer</option>
          </select>
          <button className="button primary small" disabled={busy}>
            {busy ? <Loader2 size={14} className="spin" /> : <UserPlus size={14} />} Invite
          </button>
        </form>
      )}

      <ul className="share-list">
        {loading ? <li className="muted"><Loader2 size={14} className="spin" /> Loading…</li> : members.map(member => (
          <li key={member.userId}>
            <i className="share-avatar">{(member.name || member.email || "?").charAt(0).toUpperCase()}</i>
            <div>
              <b>{member.name || member.email}{member.you ? " (you)" : ""}</b>
              <small>{member.email}{member.status === "PENDING" ? " · Pending" : ""}{member.editRequested ? " · Wants edit access" : ""}</small>
            </div>
            {member.role === "OWNER" ? (
              <span className="share-role owner"><Crown size={12} /> Owner</span>
            ) : isOwner ? (
              <select value={member.role} onChange={event => changeRole(member, event.target.value)} aria-label={`Role for ${member.email}`}>
                <option value="EDITOR">Editor</option>
                <option value="VIEWER">Viewer</option>
              </select>
            ) : (
              <span className="share-role">{member.role === "EDITOR" ? "Editor" : "Viewer"}</span>
            )}
            {isOwner && member.role !== "OWNER" && member.status !== "PENDING" && (
              <button type="button" className="ws-icon-button" onClick={() => makeOwner(member)} title="Make owner">
                <Crown size={14} />
              </button>
            )}
            {isOwner && member.editRequested && member.role === "VIEWER" && (
              <button type="button" className="button primary small" onClick={() => changeRole(member, "EDITOR")}>
                Approve as Editor
              </button>
            )}
            {member.role !== "OWNER" && (isOwner || member.you) && (
              <button type="button" className="ws-icon-button" onClick={() => remove(member)} title={member.you ? "Leave project" : "Remove"}>
                {member.you ? <LogOut size={14} /> : <Trash2 size={14} />}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
