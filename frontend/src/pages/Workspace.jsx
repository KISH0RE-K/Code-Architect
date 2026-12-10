import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft, Check, ChevronDown, ChevronRight, Code2, Copy, FileCode2,
  FileText, Folder, Loader2, MessageSquare, PanelLeft, Pencil, RefreshCw,
  Save, Search, Send, Sparkles, WandSparkles, Github, Triangle, Trash2,
  History, MonitorPlay, RotateCcw, X, Eye, AlertTriangle
} from "lucide-react";
import { createPortal } from "react-dom";
import Markdown from "../components/Markdown";
import DiffView from "../components/DiffView";
import LivePreview from "../components/LivePreview";
import TestStatus from "../components/TestStatus";
import { useApp, isProjectOwner } from "../context/AppContext";
import { projectApi } from "../services/api";
import "./Workspace.css";

const normalizePath = value => String(value || "")
  .replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+/g, "/").trim();

const filePath = file => normalizePath(file?.filePath || file?.path || file?.name);
const fileName = file => filePath(file).split("/").pop() || "Untitled";

const timeAgo = value => {
  const time = Date.parse(value);
  if (!time) return "";
  const minutes = Math.floor((Date.now() - time) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(time).toLocaleDateString();
};

function unwrap(response) {
  let value = response?.data ?? response;
  for (let i = 0; i < 3 && value && !Array.isArray(value) &&
    typeof value === "object" && Object.prototype.hasOwnProperty.call(value, "data"); i++) {
    value = value.data;
  }
  return value;
}

function getFiles(response) {
  const value = unwrap(response);
  if (Array.isArray(value)) return value;
  return value?.files || value?.generatedFiles || value?.items || [];
}

function makeTree(files) {
  const root = { name: "", path: "", type: "folder", children: new Map() };
  files.forEach(file => {
    const path = filePath(file);
    if (!path) return;
    const parts = path.split("/").filter(Boolean);
    let node = root;
    parts.forEach((part, index) => {
      const isFile = index === parts.length - 1;
      const key = part.toLowerCase();
      if (!node.children.has(key)) {
        node.children.set(key, isFile
          ? { name: part, path, type: "file", file }
          : { name: part, path: parts.slice(0, index + 1).join("/"), type: "folder", children: new Map() });
      }
      node = node.children.get(key);
      if (isFile) node.file = file;
    });
  });
  const sort = node => [...node.children.values()]
    .sort((a, b) => a.type === b.type ? a.name.localeCompare(b.name) : a.type === "folder" ? -1 : 1)
    .map(item => item.type === "folder" ? { ...item, children: sort(item) } : item);
  return sort(root);
}

export default function Workspace() {
  const { id } = useParams();
  const { projects = [], notify = () => {} } = useApp();
  const project = projects.find(item => String(item.id) === String(id));
  // Shared projects: VIEWERs are read-only.
  const readOnly = project?.role === "VIEWER";

  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [code, setCode] = useState("");
  const [savedCode, setSavedCode] = useState("");
  const [search, setSearch] = useState("");
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showExplorer, setShowExplorer] = useState(true);
  const [showAssistant, setShowAssistant] = useState(false);
  const [explorerWidth, setExplorerWidth] = useState(280);
  // Separate, persistent conversations for each assistant mode and project.
  const [aiMode, setAiMode] = useState("ASK");
  const [modeChats, setModeChats] = useState({});
  const [chatStorageReady, setChatStorageReady] = useState(false);
  const chatStorageLoadedKeyRef = useRef(null);
  const chat = modeChats[aiMode] || [];
  const setChat = updater => setModeChats(previous => {
    const current = previous[aiMode] || [];
    const next = typeof updater === "function" ? updater(current) : updater;
    return { ...previous, [aiMode]: next };
  });
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [applying, setApplying] = useState(null);
  const [applied, setApplied] = useState({});
  const [expanded, setExpanded] = useState({});
  // const [mobileExplorer, setMobileExplorer] = useState(false);
  // Version history: { versions, loading, selected: {id, content}, restoring }
  const [history, setHistory] = useState(null);
  // Project-wide activity logs are separate from per-file version history.
  const [projectLogs, setProjectLogs] = useState(null);
  const [logsLoading, setLogsLoading] = useState(false);
  // AI edit under review: { key, edit, oldText }
  const [review, setReview] = useState(null);
  // Save/restore conflict: { filePath, currentContent, currentVersion, editorName, changedAt, mine, showDiff, run }
  const [conflict, setConflict] = useState(null);
  // Live preview: null | { loading } | { files }
  const [preview, setPreview] = useState(null);
  const resizeRef = useRef(null);
  const chatEndRef = useRef(null);
  const selectedFileRef = useRef(null);
  selectedFileRef.current = selectedFile;

  const dirty = code !== savedCode;
  const uniqueFiles = useMemo(() => {
    const seen = new Set();
    return files.filter(file => {
      const path = filePath(file).toLowerCase();
      if (!path || seen.has(path)) return false;
      seen.add(path);
      return true;
    });
  }, [files]);

  const tree = useMemo(() => makeTree(uniqueFiles), [uniqueFiles]);
  const filteredTree = useMemo(() => {
    if (!search.trim()) return tree;
    const q = search.toLowerCase();
    const filter = nodes => nodes.map(node => {
      if (node.type === "file") return node.path.toLowerCase().includes(q) ? node : null;
      const children = filter(node.children);
      return children.length ? { ...node, children } : null;
    }).filter(Boolean);
    return filter(tree);
  }, [tree, search]);

  const chatStorageKey = `codearchitect:workspace-assistant:${id}`;

  useEffect(() => {
    setChatStorageReady(false);
    chatStorageLoadedKeyRef.current = null;
    try {
      const saved = JSON.parse(localStorage.getItem(chatStorageKey) || "{}");
      setModeChats(saved && typeof saved === "object" ? saved : {});
    } catch (error) {
      console.warn("Unable to restore AI Assistant conversations:", error);
      setModeChats({});
    } finally {
      chatStorageLoadedKeyRef.current = chatStorageKey;
      setChatStorageReady(true);
    }
  }, [chatStorageKey]);

  useEffect(() => {
    if (!chatStorageReady || chatStorageLoadedKeyRef.current !== chatStorageKey) return;
    try {
      localStorage.setItem(chatStorageKey, JSON.stringify(modeChats));
    } catch (error) {
      console.warn("Unable to persist AI Assistant conversations:", error);
      notify("AI chat history could not be saved in this browser. Check available storage.", "warning");
    }
  }, [modeChats, chatStorageKey, chatStorageReady, notify]);

  const loadFiles = useCallback(async () => {
    setLoadingFiles(true);
    try {
      const projectFiles = getFiles(await projectApi.listFiles(id));
      console.table(projectFiles.map(file => ({
  path: filePath(file),
  id: file.id
})));
      setFiles(projectFiles);

      // Open README.md automatically when the workspace first loads.
      // Prefer the project-root README, then the shallowest nested README.
      const readme = projectFiles
        .filter(file => file?.id && fileName(file).toLowerCase() === "readme.md")
        .sort((a, b) => {
          const aPath = filePath(a);
          const bPath = filePath(b);
          const aDepth = aPath.split("/").length;
          const bDepth = bPath.split("/").length;
          if (aDepth !== bDepth) return aDepth - bDepth;
          return aPath.localeCompare(bPath);
        })[0];

      if (readme && !selectedFileRef.current) {
        setSelectedFile(readme);
        setLoadingFile(true);
        setFileError("");
        setEditing(false);
        try {
          const result = unwrap(await projectApi.getFile(id, readme.id));
          const content = result?.content ?? result?.fileContent ?? "";
          setSelectedFile({ ...readme, ...result, id: readme.id });
          setCode(content);
          setSavedCode(content);
        } catch (error) {
          console.error("Unable to load README.md", error);
          setFileError(error.response?.data?.message || error.message || "Unable to load README.md.");
        } finally {
          setLoadingFile(false);
        }
      }
    } catch (error) {
      console.error("Unable to load project files", error);
      setFiles([]);
      notify(error.response?.data?.message || "Unable to load workspace files.");
    } finally {
      setLoadingFiles(false);
    }
  }, [id, notify]);

  useEffect(() => { loadFiles(); }, [loadFiles]);

  const openFile = async file => {
    if (!file?.id) {
      setFileError("The files API did not return this file's database ID. Update FileSummaryDTO to include id, then refresh the Explorer.");
      return;
    }
    if (dirty && !window.confirm("Discard unsaved changes and open another file?")) return;
    setSelectedFile(file);
    setLoadingFile(true);
    setFileError("");
    setEditing(false);
    setCode("");
    setSavedCode("");
    try {
      const result = unwrap(await projectApi.getFile(id, file.id));
      const content = result?.content ?? result?.fileContent ?? "";
      setSelectedFile(previous => ({ ...previous, ...result, id: file.id }));
      setCode(content);
      setSavedCode(content);
      // if (window.innerWidth <= 900) setMobileExplorer(false);
    } catch (error) {
      console.error("Unable to load file content", error);
      setFileError(error.response?.data?.message || error.message || "Unable to load file content.");
    } finally {
      setLoadingFile(false);
    }
  };

  // const saveFile = async () => {
  //   if (!selectedFile?.id || !dirty) return;
  //   setSaving(true);
  //   try {
  //     const result = unwrap(await projectApi.saveFile(id, selectedFile.id, { content: code, changeSource: "MANUAL" }));
  //     const content = result?.content ?? result?.fileContent ?? code;
  //     setCode(content);
  //     setSavedCode(content);
  //     setSelectedFile(previous => ({ ...previous, ...result, id: selectedFile.id }));
  //     setEditing(false);
  //     notify("File saved successfully.");
  //   } catch (error) {
  //     notify(error.response?.data?.message || "Unable to save file.");
  //   } finally {
  //     setSaving(false);
  //   }
  // };
    const persistFile = async (expectedVersion, contentToSave) => {
    setSaving(true);
    try {
      const payload = { content: contentToSave, changeSource: "MANUAL" };
      if (expectedVersion) payload.expectedVersion = expectedVersion;
      const result = unwrap(await projectApi.saveFile(id, selectedFile.id, payload));
      const content = result?.content ?? result?.fileContent ?? contentToSave;
      setCode(content);
      setSavedCode(content);
      setSelectedFile(previous => ({ ...previous, ...result, id: selectedFile.id }));
      setEditing(false);
      setConflict(null);
      notify("File saved successfully.");
    } catch (error) {
      const body = error.response?.data;
      if (error.response?.status === 409 && body?.errorCode === "ERR_FILE_CONFLICT") {
        setConflict({
          ...body.data,
          mine: contentToSave,
          showDiff: false,
          run: version => persistFile(version, contentToSave)
        });
      } else {
        notify(body?.message || "Unable to save file.");
      }
    } finally {
      setSaving(false);
    }
  };

  const saveFile = () => {
    if (!selectedFile?.id || !dirty) return;
    return persistFile(selectedFile.version, code);
  };

  const reloadTheirs = () => {
    const theirs = conflict?.currentContent ?? "";
    setCode(theirs);
    setSavedCode(theirs);
    setSelectedFile(previous => ({ ...previous, version: conflict?.currentVersion }));
    setEditing(false);
    setConflict(null);
  };

  const requestEditAccess = async () => {
    try {
      await projectApi.requestEditAccess(id);
      notify("Edit access requested. The owner has been notified.", "success");
    } catch (error) {
      notify(error.response?.data?.message || "Unable to send the request.", "error");
    }
  };

  const copyFile = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notify("File content copied.");
    } catch {
      notify("Clipboard access is unavailable.");
    }
  };

  const sendMessage = async (text = prompt) => {
    const message = String(text || "").trim();
    if (!message || sending) return;

    const history = chat.filter(item => !item.error).slice(-10)
      .map(item => ({ role: item.role, content: String(item.content || "").slice(0, 8000) }));
    setChat(previous => [...previous, { role: "user", content: message, mode: aiMode }]);
    setPrompt("");
    setSending(true);
    try {
      const response = await projectApi.assistantChat(id, {
        message, mode: aiMode, history,
        activeFilePath: selectedFile ? filePath(selectedFile) : undefined,
        activeFileContent: selectedFile ? code.slice(0, 60000) : undefined
      });
      const result = unwrap(response);
      if (!result || typeof result.reply !== "string" || !result.reply.trim()) {
        throw new Error("The AI service returned an empty response. Please try again.");
      }
      setChat(previous => [...previous, {
        role: "assistant", mode: aiMode, content: result.reply,
        edits: Array.isArray(result.edits) ? result.edits : []
      }]);
    } catch (error) {
      const status = error.response?.status;
      const serverMessage = error.response?.data?.message || error.response?.data?.error;
      let messageText = serverMessage || error.message;
      if (status === 401 || status === 403) messageText = serverMessage || "Your session may have expired or you do not have access to this project. Sign in again and retry.";
      else if (status === 429) messageText = serverMessage || "AI request limit reached. Please wait before trying again.";
      else if (status >= 500) messageText = serverMessage || "The AI service is temporarily unavailable. Check the backend and Gemini configuration, then retry.";
      else if (!error.response) messageText = "Could not connect to the AI service. Check that the backend is running and your network is available.";
      setChat(previous => [...previous, {
        role: "assistant", error: true, retryText: message, mode: aiMode, content: messageText || "Assistant request failed. Please try again."
      }]);
    } finally {
      setSending(false);
    }
  };

  const applyEdit = async (key, edit, { silent = false } = {}) => {
    const existing = uniqueFiles.find(file => filePath(file) === normalizePath(edit.filePath));
    // Don't silently discard the user's unsaved edits to the same file.
    if (!silent && existing?.id && selectedFile?.id === existing.id && dirty &&
        !window.confirm(`${edit.filePath} has unsaved changes. Replace them with the assistant's version?`)) {
      return false;
    }
    setApplying(key);
    try {
      if (existing?.id) {
        const result = unwrap(await projectApi.saveFile(id, existing.id, { content: edit.content, changeSource: "AI" }));
        if (selectedFile?.id === existing.id) {
          const content = result?.content ?? result?.fileContent ?? edit.content;
          setCode(content); setSavedCode(content);
          setSelectedFile(previous => ({ ...previous, version: result?.version }));
        }
      } else {
        await projectApi.createFile(id, { filePath: edit.filePath, content: edit.content, changeSource: "AI" });
      }
      if (!silent) await loadFiles();
      setApplied(previous => ({ ...previous, [key]: true }));
      if (!silent) notify(`${edit.filePath} applied.`, "success");
      return true;
    } catch (error) {
      notify(error.response?.data?.message || "Unable to apply assistant edit.", "error");
      return false;
    } finally {
      setApplying(null);
    }
  };

  const applyAll = async (messageIndex, edits) => {
    const pending = edits.map((edit, i) => [`${messageIndex}-${i}`, edit]).filter(([key]) => !applied[key]);
    const touchesDirty = dirty && pending.some(([, edit]) => normalizePath(edit.filePath) === filePath(selectedFile));
    if (touchesDirty && !window.confirm("One of these files has unsaved changes. Replace them?")) return;
    let count = 0;
    for (const [key, edit] of pending) {
      if (await applyEdit(key, edit, { silent: true })) count++;
    }
    await loadFiles();
    if (count) notify(`${count} ${count === 1 ? "file" : "files"} applied.`, "success");
  };

  // ---------- Project activity logs ----------
  const loadProjectLogs = async () => {
    setLogsLoading(true);
    try {
      const result = unwrap(await projectApi.getProjectLogs(id));
      setProjectLogs(Array.isArray(result) ? result : []);
    } catch (error) {
      setProjectLogs(null);
      notify(error.response?.data?.message || "Unable to load project logs.", "error");
    } finally {
      setLogsLoading(false);
    }
  };

  const openProjectLogs = async () => {
    setProjectLogs([]);
    await loadProjectLogs();
  };

  // ---------- Version history ----------
  const openHistory = async () => {
    if (!selectedFile?.id) return;
    setHistory({ versions: [], loading: true, selected: null });
    try {
      const versions = unwrap(await projectApi.fileVersions(id, selectedFile.id)) || [];
      setHistory({ versions: Array.isArray(versions) ? versions : [], loading: false, selected: null });
    } catch (error) {
      setHistory(null);
      notify(error.response?.data?.message || "Unable to load file history.", "error");
    }
  };

  const selectVersion = async version => {
    setHistory(current => ({ ...current, selected: { id: version.id, loading: true } }));
    try {
      const result = unwrap(await projectApi.fileVersion(id, selectedFile.id, version.id));
      setHistory(current => ({ ...current, selected: { id: version.id, content: result?.content ?? "" } }));
    } catch (error) {
      notify(error.response?.data?.message || "Unable to load this version.", "error");
    }
  };

    const runRestore = async (versionId, restoredContent, expectedVersion) => {
    setHistory(current => (current ? { ...current, restoring: true } : current));
    try {
      const result = unwrap(await projectApi.restoreFileVersion(id, selectedFile.id, versionId, expectedVersion));
      const content = result?.content ?? result?.fileContent ?? restoredContent;
      setCode(content);
      setSavedCode(content);
      setSelectedFile(previous => ({ ...previous, version: result?.version }));
      setEditing(false);
      setHistory(null);
      setConflict(null);
      notify("Version restored. The previous content was saved to history.", "success");
    } catch (error) {
      setHistory(current => (current ? { ...current, restoring: false } : current));
      const body = error.response?.data;
      if (error.response?.status === 409 && body?.errorCode === "ERR_FILE_CONFLICT") {
        setConflict({
          ...body.data,
          mine: restoredContent,
          showDiff: false,
          run: version => runRestore(versionId, restoredContent, version)
        });
      } else {
        notify(body?.message || "Unable to restore this version.", "error");
      }
    }
  };

  const restoreVersion = async () => {
    const versionId = history?.selected?.id;
    if (!versionId) return;
    if (dirty && !window.confirm("Discard your unsaved changes and restore this version?")) return;
    await runRestore(versionId, history.selected.content, selectedFile.version);
  };

  // ---------- AI edit review (diff) ----------
  const reviewEdit = async (key, edit) => {
    const existing = uniqueFiles.find(file => filePath(file) === normalizePath(edit.filePath));
    if (!existing?.id) return setReview({ key, edit, oldText: "" });
    if (selectedFile?.id === existing.id) return setReview({ key, edit, oldText: code });
    setReview({ key, edit, oldText: null });
    try {
      const result = unwrap(await projectApi.getFile(id, existing.id));
      setReview({ key, edit, oldText: result?.content ?? result?.fileContent ?? "" });
    } catch {
      setReview({ key, edit, oldText: "" });
    }
  };

  // ---------- Live preview ----------
  const openPreview = async () => {
    setPreview({ loading: true });
    try {
      const list = uniqueFiles.filter(file => file?.id).slice(0, 400);
      const loaded = [];
      for (let i = 0; i < list.length; i += 8) {
        const batch = await Promise.all(list.slice(i, i + 8).map(async file => {
          try {
            const result = unwrap(await projectApi.getFile(id, file.id));
            return { path: filePath(file), content: result?.content ?? result?.fileContent ?? "" };
          } catch {
            return null;
          }
        }));
        loaded.push(...batch.filter(Boolean));
      }
      setPreview({ files: loaded });
    } catch (error) {
      setPreview(null);
      notify("Unable to load files for the preview.", "error");
    }
  };

  const copyText = async text => {
    try { await navigator.clipboard.writeText(text); notify("Copied to clipboard.", "success"); }
    catch { notify("Clipboard access is unavailable.", "error"); }
  };

  useEffect(() => {
    const box = chatEndRef.current?.parentElement;
    if (box && (chat.length || sending)) box.scrollTop = box.scrollHeight;
  }, [chat, sending]);

  useEffect(() => {
    const onMove = event => {
      if (!resizeRef.current) return;
      setExplorerWidth(Math.max(210, Math.min(520, resizeRef.current.width + event.clientX - resizeRef.current.x)));
    };
    const onUp = () => { resizeRef.current = null; document.body.classList.remove("workspace-is-resizing"); };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.classList.remove("workspace-is-resizing");
    };
  }, []);

  const beginResize = event => {
    if (window.innerWidth <= 900) return;
    event.preventDefault();
    resizeRef.current = { x: event.clientX, width: explorerWidth };
    document.body.classList.add("workspace-is-resizing");
  };

  const toggleFolder = path => setExpanded(previous => ({
    ...previous, [path]: previous[path] === false
  }));

  const renderNodes = (nodes, depth = 0) => nodes.map(node => {
    if (node.type === "folder") {
      const isOpen = expanded[node.path] !== false || Boolean(search);
      return <div className="ws-tree-folder" key={`dir-${node.path}`}>
        <button className="ws-tree-row folder" style={{ paddingLeft: 10 + depth * 15 }}
          onClick={() => toggleFolder(node.path)}>
          {isOpen ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
          <Folder size={15}/><span>{node.name}</span>
        </button>
        {isOpen && <div>{renderNodes(node.children, depth + 1)}</div>}
      </div>;
    }
    const active = String(selectedFile?.id) === String(node.file?.id);
    return <button key={`file-${node.path}`}
      className={`ws-tree-row file ${active ? "active" : ""}`}
      style={{ paddingLeft: 28 + depth * 15 }} title={node.path}
      onClick={() => openFile(node.file)}>
      <FileCode2 size={14}/><span>{node.name}</span>
    </button>;
  });

  const activeName = selectedFile ? fileName(selectedFile) : "";
  const suggestions = activeName
    ? [`Explain how ${activeName} works`, `Find bugs in ${activeName}`, `Add error handling to ${activeName}`, `Refactor ${activeName} for readability`]
    : ["Give me an overview of this project", "Where is the app's entry point?", "How do I run this project locally?", "Find potential security issues"];

  return <main className="workspace-page">
    <header className="workspace-page-header">
      <div className="workspace-page-top">
        <Link to="/projects" className="ws-back"><ArrowLeft size={16}/> My Projects</Link>
        <div className="ws-top-links">
                    <Link to={`/projects/${id}`} className="ws-manage">Manage Project</Link>
        </div>
      </div>
      <div className="workspace-heading">
        <span>PROJECT WORKSPACE</span>
        <h1>{project?.name || "Project Workspace"}</h1>
        <p>{project?.description || "Manage your source files, edit code and use AI assistance."}</p>
      </div>
    </header>

    <section className="workspace-shell">
      <div className="workspace-toolbar">
        <div className="ws-toolbar-left">
          <button
  type="button"
  className="ws-icon-button ws-explorer-toggle"
  onClick={() => setShowExplorer(prev => !prev)}
  title={showExplorer ? "Close Explorer" : "Open Explorer"}
  aria-label={showExplorer ? "Close Explorer" : "Open Explorer"}
>
  <PanelLeft size={17} />
</button>
          <div className="ws-breadcrumb"><Folder size={15}/><span>Project</span><ChevronRight size={14}/><b>{project?.name || "Workspace"}</b></div>
          <button className="ws-action-button" onClick={openPreview} disabled={preview?.loading} title="Run the project's frontend"><MonitorPlay size={14}/> {preview?.loading ? "Loading..." : "Preview"}</button>
          <button className="ws-action-button" onClick={openProjectLogs} title="Project activity logs"><History size={14}/> Logs</button>
          <button className="ws-assistant-toggle" onClick={() => setShowAssistant(value => !value)}><Sparkles size={15}/>{showAssistant ? "Hide Assistant" : "AI Assistant"}</button>

        </div>
        <TestStatus projectId={id} canRun={isProjectOwner(project)} />
        <div className="ws-status">{saving ? <><Loader2 className="ws-spin" size={14}/> Saving...</> : dirty ? "Unsaved changes" : <><Check size={14}/> All changes saved</>}</div>
      </div>

      <div
        className={`workspace-main ${showAssistant ? "with-assistant" : ""}`}
        style={{ "--explorer-width": `${explorerWidth}px` }}
      >
       {showExplorer && ( <aside className="workspace-sidebar" style={{ "--explorer-width": `${explorerWidth}px` }}>
          <div className="ws-sidebar-header">
            <div><Folder size={16}/><b>Explorer</b></div>
            <button className="ws-icon-button" onClick={loadFiles} disabled={loadingFiles} title="Refresh files"><RefreshCw size={15} className={loadingFiles ? "ws-spin" : ""}/></button>
          </div>
          <label className="ws-search"><Search size={15}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search files..."/></label>
          <div className="ws-project-root"><ChevronDown size={14}/><Folder size={15}/><b>{project?.name || "Project"}</b></div>
          <div className="ws-file-tree">
            {loadingFiles ? <div className="ws-empty"><Loader2 className="ws-spin"/><span>Loading files...</span></div>
              : filteredTree.length ? renderNodes(filteredTree)
              : <div className="ws-empty"><FileText size={24}/><span>No files found.</span></div>}
          </div>
          <footer className="ws-sidebar-footer"><FileCode2 size={14}/>{uniqueFiles.length} files</footer>
        </aside>)}

       {showExplorer && ( <div className="workspace-resizer" role="separator" aria-label="Resize file explorer"
          aria-valuemin={210} aria-valuemax={520} aria-valuenow={explorerWidth} tabIndex={0}
          onPointerDown={beginResize} onDoubleClick={() => setExplorerWidth(280)}
          onKeyDown={event => {
            if (event.key === "ArrowLeft") setExplorerWidth(width => Math.max(210, width - 15));
            if (event.key === "ArrowRight") setExplorerWidth(width => Math.min(520, width + 15));
          }}/ >
            )}

        <section className="workspace-editor">
          <div className="ws-editor-header">
            <div className="ws-editor-tab"><Code2 size={15}/><span>Code</span></div>
            <div className="ws-editor-actions">
              {selectedFile && <button className="ws-action-button" onClick={copyFile}><Copy size={14}/> Copy</button>}
              {selectedFile && <button className="ws-action-button" onClick={openHistory} title="File history"><History size={14}/> History</button>}
              {selectedFile && !editing && !readOnly && <button className="ws-action-button" onClick={() => setEditing(true)}><Pencil size={14}/> Edit</button>}
              {readOnly && <span className="ws-readonly-badge"><Eye size={13}/> View only</span>}
              {readOnly && <button className="ws-action-button" onClick={requestEditAccess}>Request edit access</button>}
              {selectedFile && editing && <>
                <button className="ws-action-button" onClick={() => { setCode(savedCode); setEditing(false); }}>Cancel</button>
                <button className="ws-primary-button" onClick={saveFile} disabled={!dirty || saving}><Save size={14}/> {saving ? "Saving..." : "Save"}</button>
              </>}
              {/* <button className="ws-mobile-explorer" onClick={() => setMobileExplorer(value => !value)}><PanelLeft size={16}/></button> */}
            </div>
          </div>
          <div className="ws-file-path">
            <div><FileCode2 size={15}/><span>{selectedFile ? filePath(selectedFile) : "Select a file to start editing"}</span></div>
            <span>{selectedFile ? fileName(selectedFile).split(".").pop().toUpperCase() : "TEXT"}</span>
          </div>
          <div className="ws-code-area">
            {loadingFile ? <div className="ws-editor-empty"><Loader2 className="ws-spin" size={25}/><p>Loading file content...</p></div>
              : fileError ? <div className="ws-editor-empty ws-error"><FileText size={28}/><h3>Unable to open this file</h3><p>{fileError}</p><button className="ws-action-button" onClick={() => selectedFile && openFile(selectedFile)}>Retry</button></div>
              : selectedFile ? <textarea className="ws-code-input" value={code} onChange={event => setCode(event.target.value)}
                readOnly={!editing} spellCheck="false" autoCapitalize="off" autoComplete="off" autoCorrect="off"
                aria-label="Source code editor" />
              : <div className="ws-editor-empty"><div className="ws-welcome-icon"><Code2 size={34}/></div><h3>Welcome to your workspace</h3><p>Select a file from Explorer to view and edit its source code.</p></div>}
          </div>
          <footer className="ws-editor-footer"><span>{code.length} characters · {code.split("\n").length} lines</span><span>{editing ? "Editing" : "Read only"} · UTF-8</span></footer>
        </section>

        {showAssistant && <aside className="workspace-ai">
          <header className="ws-ai-header"><div className="ws-ai-icon"><Sparkles size={18}/></div><div><b>AI Assistant</b><small>{aiMode === "ASK" ? "Ask questions about your project" : aiMode === "EDIT" ? "Generate changes for your approval" : aiMode === "ADD_FEATURE" ? "Describe a feature; get new and changed files" : "Investigate bugs and suggest fixes"}</small></div>{chat.length > 0 && <button className="ws-icon-button ws-ai-clear" onClick={() => { if (window.confirm(`Clear ${aiMode.toLowerCase()} mode conversation?`)) { setChat([]); setApplied({}); } }} title={`Clear ${aiMode.toLowerCase()} conversation`} aria-label="Clear conversation"><Trash2 size={15}/></button>}</header>
          <div className="ws-ai-modes" role="tablist" aria-label="AI Assistant mode">
            {[{ id: "ASK", label: "Ask", hint: "Questions" }, { id: "EDIT", label: "Edit", hint: "Code changes" }, { id: "DEBUG", label: "Debug", hint: "Find bugs" }, { id: "ADD_FEATURE", label: "Add feature", hint: "New feature across files" }].map(mode => <button key={mode.id} type="button" role="tab" aria-selected={aiMode === mode.id} className={aiMode === mode.id ? "active" : ""} disabled={sending || (readOnly && mode.id === "ADD_FEATURE")} onClick={() => { setAiMode(mode.id); setApplied({}); }} title={mode.hint}>{mode.label}</button>)}
          </div>
          <div className="ws-ai-chat">
            {!chat.length && <div className="ws-ai-welcome"><WandSparkles size={22}/><b>{aiMode === "ASK" ? "Ask about your project" : aiMode === "EDIT" ? "What would you like to change?" : aiMode === "ADD_FEATURE" ? "What feature should I add?" : "What should I investigate?"}</b><p>{aiMode === "ASK" ? "Get explanations grounded in your project files." : aiMode === "EDIT" ? "Describe the change. Review every proposed file before applying it." : "Describe the error or unexpected behaviour. I will investigate and suggest fixes."}</p><span>Suggested tasks</span>{suggestions.map(item => <button key={item} onClick={() => sendMessage(item)}><MessageSquare size={14}/>{item}</button>)}</div>}
            {chat.map((item, index) => <article key={index} className={`ws-chat-message ${item.role} ${item.error ? "error" : ""}`}>
              {item.role === "assistant" && !item.error ? <Markdown text={item.content}/> : <p>{item.content}</p>}
              {item.role === "assistant" && !item.error && <button className="ws-copy-reply" onClick={() => copyText(item.content)} title="Copy answer"><Copy size={12}/> Copy</button>}
              {item.error && item.retryText && <button className="ws-retry-message" disabled={sending} onClick={() => sendMessage(item.retryText)}><RefreshCw size={12}/> Retry</button>}
              {item.edits?.map((edit, editIndex) => {
                const key = `${index}-${editIndex}`;
                const action = edit.action || (uniqueFiles.some(file => filePath(file) === normalizePath(edit.filePath)) ? "UPDATE" : "CREATE");
                return <div className="ws-edit-card" key={key}>
                  <div className="ws-edit-head"><span className={`ws-edit-badge ${action.toLowerCase()}`}>{action === "CREATE" ? "New" : "Edit"}</span><b title={edit.filePath}>{edit.filePath}</b></div>
                  <p>{edit.summary}</p>
                  <div className="ws-edit-actions">
                    <button className="ws-action-button" onClick={() => reviewEdit(key, edit)}><Eye size={13}/> Review diff</button>
                  </div>
                  <button className="ws-primary-button" disabled={readOnly || Boolean(applied[key]) || applying !== null} onClick={() => applyEdit(key, edit)}>{applied[key] ? <><Check size={13}/> Applied</> : applying === key ? "Applying..." : "Apply to project"}</button>
                </div>;
              })}
              {item.edits?.length > 1 && item.edits.some((_, editIndex) => !applied[`${index}-${editIndex}`]) &&
                <button className="ws-apply-all" disabled={readOnly || applying !== null} onClick={() => applyAll(index, item.edits)}><Check size={13}/> Apply all {item.edits.length} changes</button>}
            </article>)}
            {sending && <div className="ws-chat-message assistant ws-typing"><span/><span/><span/><small>Reading your code…</small></div>}
            <div ref={chatEndRef}/>
          </div>
          <div className="ws-ai-input"><textarea rows={3} value={prompt} onChange={event => setPrompt(event.target.value)} placeholder={aiMode === "ASK" ? "Ask a question about your project..." : aiMode === "EDIT" ? "Describe the code change you want..." : aiMode === "ADD_FEATURE" ? "Describe the feature you want to add..." : "Describe the bug, error or unexpected behaviour..."} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); }}}/><div><small>{aiMode === "ASK" ? "Ask mode does not apply code changes." : "Suggested changes are never saved until you apply them."} · History saved per mode</small><button className="ws-primary-button" onClick={() => sendMessage()} disabled={sending || !prompt.trim()}><Send size={14}/> Send</button></div></div>
        </aside>}
      </div>
    </section>

    {preview?.files && <LivePreview files={preview.files} liveUrl={project?.liveUrl} onClose={() => setPreview(null)} />}

    {projectLogs !== null && createPortal(
      <div className="ca-modal-overlay" onMouseDown={event => event.target === event.currentTarget && setProjectLogs(null)}>
        <section className="ca-modal ws-logs-modal" role="dialog" aria-modal="true" aria-labelledby="ws-logs-title">
          <button className="ca-modal-close" onClick={() => setProjectLogs(null)} aria-label="Close"><X size={17}/></button>
          <div className="ws-logs-heading">
            <div>
              <h2 id="ws-logs-title"><History size={19}/> Project Logs</h2>
              <p>Activity across all files in {project?.name || "this project"}</p>
            </div>
            <button className="ws-action-button" onClick={loadProjectLogs} disabled={logsLoading}>
              <RefreshCw size={14} className={logsLoading ? "ws-spin" : ""}/> Refresh
            </button>
          </div>
          <div className="ws-logs-list">
            {logsLoading ? (
              <div className="ws-empty"><Loader2 className="ws-spin"/><span>Loading project logs...</span></div>
            ) : !projectLogs?.length ? (
              <div className="ws-empty"><History size={28}/><span>No activity recorded yet.</span><small>File changes will appear here.</small></div>
            ) : projectLogs.map(log => (
              <article className="ws-log-item" key={log.id}>
                <div className={`ws-log-icon ${String(log.action || "").toLowerCase()}`}>
                  {log.action === "CREATE" ? <FileCode2 size={16}/> : log.action === "DELETE" ? <Trash2 size={16}/> : log.action === "RESTORE" ? <RotateCcw size={16}/> : <Pencil size={16}/>}
                </div>
                <div className="ws-log-content">
                  <div className="ws-log-top">
                    <strong>{log.action}</strong>
                    <span className={`ws-log-source ${String(log.source || "").toLowerCase()}`}>{log.source}</span>
                  </div>
                  <b className="ws-log-path">{log.filePath}</b>
                  <p>{log.message}</p>
                  <small>{log.actorName ? `${log.actorName} · ${timeAgo(log.createdAt)}` : (log.createdAt ? new Date(log.createdAt).toLocaleString() : "Time unavailable")}</small>
                </div>
              </article>
            ))}
          </div>
          <div className="ca-modal-actions"><button className="button secondary" onClick={() => setProjectLogs(null)}>Close</button></div>
        </section>
      </div>,
      document.body
    )}

    {history && createPortal(
      <div className="ca-modal-overlay" onMouseDown={event => event.target === event.currentTarget && !history.restoring && setHistory(null)}>
        <section className="ca-modal ws-history-modal" role="dialog" aria-modal="true" aria-labelledby="ws-history-title">
          <button className="ca-modal-close" onClick={() => setHistory(null)} disabled={history.restoring} aria-label="Close"><X size={17}/></button>
          <h2 id="ws-history-title"><History size={18}/> History · {fileName(selectedFile)}</h2>
          <div className="ws-history-layout">
            <ul className="ws-history-list">
              {history.loading ? <li className="muted"><Loader2 className="ws-spin" size={14}/> Loading…</li>
                : history.versions.length === 0 ? <li className="muted">No earlier versions yet. Versions are saved every time the file changes.</li>
                : history.versions.map(version => (
                  <li key={version.id}>
                    <button className={history.selected?.id === version.id ? "active" : ""} onClick={() => selectVersion(version)}>
                      <b>{new Date(version.createdAt).toLocaleString()}</b>
                      <small>{version.authorName ? `${version.authorName} · ${timeAgo(version.createdAt)} · ` : ""}{version.reason === "BEFORE_RESTORE" ? "Before restore" : "Edit"} · {Number(version.size || 0).toLocaleString()} chars</small>
                    </button>
                  </li>
                ))}
            </ul>
            <div className="ws-history-diff">
              {!history.selected ? <p className="muted">Select a version to compare it with the current file.</p>
                : history.selected.loading ? <p className="muted"><Loader2 className="ws-spin" size={14}/> Loading version…</p>
                : <>
                  <small className="muted">Changes from this version → current file</small>
                  <DiffView oldText={history.selected.content} newText={code} />
                </>}
            </div>
          </div>
          <div className="ca-modal-actions">
            <button className="button secondary" onClick={() => setHistory(null)} disabled={history.restoring}>Close</button>
            <button className="button primary" onClick={restoreVersion} disabled={readOnly || typeof history.selected?.content !== "string" || history.restoring}>
              <RotateCcw size={14}/> {history.restoring ? "Restoring…" : "Restore this version"}
            </button>
          </div>
        </section>
      </div>,
      document.body
    )}

    {conflict && createPortal(
      <div className="ca-modal-overlay">
        <section className="ca-modal ws-history-modal" role="alertdialog" aria-modal="true" aria-labelledby="ws-conflict-title">
          <button className="ca-modal-close" onClick={() => setConflict(null)} aria-label="Close"><X size={17}/></button>
          <h2 id="ws-conflict-title"><AlertTriangle size={18}/> This file changed while you were editing</h2>
          <p>
            {conflict.editorName ? `${conflict.editorName} saved a newer version` : "Someone saved a newer version"}
            {conflict.changedAt ? ` · ${new Date(conflict.changedAt).toLocaleString()}` : ""}.
            {" "}Choose what to do with your changes to <b>{conflict.filePath}</b>.
          </p>
          {conflict.showDiff && <DiffView oldText={conflict.currentContent} newText={conflict.mine} />}
          <div className="ca-modal-actions">
            <button className="button secondary" onClick={() => setConflict(current => ({ ...current, showDiff: !current.showDiff }))}>
              {conflict.showDiff ? "Hide comparison" : "Compare"}
            </button>
            <button className="button secondary" onClick={reloadTheirs}>Reload theirs</button>
            <button className="button primary" disabled={readOnly || saving} onClick={() => conflict.run(conflict.currentVersion)}>
              Overwrite
            </button>
          </div>
        </section>
      </div>,
      document.body
    )}

    {review && createPortal(
      <div className="ca-modal-overlay" onMouseDown={event => event.target === event.currentTarget && setReview(null)}>
        <section className="ca-modal ws-history-modal" role="dialog" aria-modal="true" aria-labelledby="ws-review-title">
          <button className="ca-modal-close" onClick={() => setReview(null)} aria-label="Close"><X size={17}/></button>
          <h2 id="ws-review-title">Review: {review.edit.filePath}</h2>
          <p>{review.edit.summary}</p>
          {review.oldText === null
            ? <p className="muted"><Loader2 className="ws-spin" size={14}/> Loading current file…</p>
            : <DiffView oldText={review.oldText} newText={review.edit.content} />}
          <div className="ca-modal-actions">
            <button className="button secondary" onClick={() => setReview(null)}>Close</button>
            <button className="button primary" disabled={readOnly || Boolean(applied[review.key]) || applying !== null}
              onClick={async () => { if (await applyEdit(review.key, review.edit)) setReview(null); }}>
              <Check size={14}/> {applied[review.key] ? "Applied" : "Apply change"}
            </button>
          </div>
        </section>
      </div>,
      document.body
    )}
  </main>;
}
