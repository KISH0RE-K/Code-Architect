import React, { useMemo, useState } from "react";
import { RefreshCw, X, ExternalLink, MonitorPlay } from "lucide-react";

/*
 * Runs a project's web frontend inside a sandboxed iframe, with no build server.
 * - Static sites: local <link>/<script> files are inlined.
 * - React/Vite (JS/JSX/TS/TSX): sources are transpiled in the iframe with Babel
 *   standalone, wired together with an import map, and npm packages load from esm.sh.
 * The iframe has no allow-same-origin, so project code cannot read this app's
 * storage or token, even for imported repositories.
 * shortcut: no Vue/Svelte/Angular, CSS modules or Node APIs; deploy for a full build.
 */

const norm = path => String(path || "").replace(/\\/g, "/").replace(/^\/+/, "");

function pickIndex(files) {
  const htmls = files.filter(f => /(^|\/)index\.html$/i.test(f.path));
  const score = f => (/type=["']module["']/.test(f.content) ? 0 : 10)
    + (/(^|\/)(public|dist|build)\//i.test(f.path) ? 20 : 0)
    + f.path.split("/").length;
  return htmls.sort((a, b) => score(a) - score(b))[0] || null;
}

// The runtime that executes inside the iframe. Kept as a plain string.
const RUNTIME = String.raw`
(function () {
  var data = JSON.parse(document.getElementById("ca-files").textContent);
  var files = data.files, root = data.root, entry = data.entry, pkgDeps = data.deps || {};
  var EXT = ["", ".jsx", ".js", ".tsx", ".ts", "/index.jsx", "/index.js", "/index.tsx", "/index.ts"];
  var missingModules = [];

  function show(msg) {
    var el = document.getElementById("ca-error");
    el.style.display = "block";
    el.textContent = msg;
  }
  window.addEventListener("error", function (e) { show(String(e.message || (e.error && e.error.stack) || e.error)); });
  window.addEventListener("unhandledrejection", function (e) { show(String(e.reason && (e.reason.stack || e.reason.message) || e.reason)); });

  // 1. In-memory storage shim for sandboxed srcdoc iframes (avoids SecurityError)
  function makeStorage() {
    var store = Object.create(null);
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[String(k)] = String(v); },
      removeItem: function (k) { delete store[String(k)]; },
      clear: function () { store = Object.create(null); },
      key: function (i) { return Object.keys(store)[i] || null; },
      get length() { return Object.keys(store).length; }
    };
  }
  ["localStorage", "sessionStorage"].forEach(function (name) {
    try { void window[name].length; } catch (_) {
      try { Object.defineProperty(window, name, { value: makeStorage(), configurable: true }); } catch (__) {}
    }
  });

  // 2. Guard history.pushState/replaceState on about:srcdoc
  try {
    var origPush = history.pushState.bind(history);
    var origReplace = history.replaceState.bind(history);
    history.pushState = function (s, t, u) { try { return origPush(s, t, u); } catch (_) {} };
    history.replaceState = function (s, t, u) { try { return origReplace(s, t, u); } catch (_) {} };
  } catch (_) {}

  function resolve(from, spec) {
    var base = from.split("/"); base.pop();
    var parts;
    if (spec.indexOf("@/") === 0) {
      parts = (root ? root.split("/") : []).concat(["src"]);
      spec = spec.slice(2);
    } else if (spec.charAt(0) === "/") {
      parts = root ? root.split("/") : [];
    } else {
      parts = base;
    }
    spec.replace(/^\//, "").split("/").forEach(function (p) {
      if (p === "..") parts.pop(); else if (p && p !== ".") parts.push(p);
    });
    var target = parts.join("/");
    for (var i = 0; i < EXT.length; i++) if (files[target + EXT[i]] !== undefined) return target + EXT[i];
    return null;
  }

    var REACT = "https://esm.sh/react@18.3.1", DOM = "https://esm.sh/react-dom@18.3.1";
  var RRD = "https://esm.sh/react-router-dom@6.28.0?external=react,react-dom&deps=react@18.3.1,react-dom@18.3.1";
  var routerShim = URL.createObjectURL(new Blob([
    'export * from "' + RRD + '";\nexport { MemoryRouter as BrowserRouter } from "' + RRD + '";\n'
  ], { type: "text/javascript" }));

  var imports = {
    "react": REACT,
    "react/jsx-runtime": REACT + "/jsx-runtime",
    "react/jsx-dev-runtime": REACT + "/jsx-dev-runtime",
    "react-dom": DOM,
    "react-dom/client": DOM + "/client",
    "react-router": RRD,
    "react-router-dom": routerShim
  };

  function bare(spec) {
    if (!imports[spec]) {
      var parts = spec.split("/");
      var pkgName = spec.charAt(0) === "@" ? parts.slice(0, 2).join("/") : parts[0];
      var subPath = spec.slice(pkgName.length);
      var ver = pkgDeps[pkgName] ? "@" + String(pkgDeps[pkgName]).replace(/^[^0-9]*/, "") : "";
      var pinned = ver && /^[0-9]/.test(ver.slice(1)) ? pkgName + ver + subPath : spec;
      imports[spec] = "https://esm.sh/" + pinned + "?external=react,react-dom,react-router,react-router-dom&deps=react@18.3.1,react-dom@18.3.1,react-router-dom@6.28.0";
    }
    return spec;
  }

  function moduleFor(path) {
    var src = files[path];
    if (/\.module\.css$/i.test(path)) {
      var cleanModule = src.replace(/@tailwind\s+[^;]+;/g, "");
      return "const s=document.createElement('style');s.textContent=" + JSON.stringify(cleanModule) + ";document.head.appendChild(s);export default new Proxy({},{get:(_,k)=>String(k)});";
    }
    if (/\.css$/i.test(path)) {
      var cleanCss = src.replace(/@tailwind\s+[^;]+;/g, "");
      return "const s=document.createElement('style');s.textContent=" + JSON.stringify(cleanCss) + ";document.head.appendChild(s);export default {};";
    }
    if (/\.json$/i.test(path)) return "export default " + src + ";";
    if (!/\.(jsx?|tsx?|mjs)$/i.test(path)) return "export default " + JSON.stringify(path.split("/").pop()) + ";";
    if (typeof Babel === "undefined") throw new Error("Babel failed to load from unpkg.com. Check your internet connection.");
    var code = Babel.transform(src, {
      filename: path,
      presets: [["react", { runtime: "automatic" }], ["typescript", { isTSX: true, allExtensions: true }]]
    }).code;
    code = code.replace(/import\.meta\.env/g, "window.__CA_ENV__");
    return code.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"']+)\2/g, function (m, pre, q, spec) {
      if (/^(https?:|data:|blob:)/.test(spec)) return m;
      if (spec.charAt(0) === "." || spec.charAt(0) === "/" || spec.indexOf("@/") === 0) {
        var hit = resolve(path, spec);
        if (!hit) {
          missingModules.push(path + " -> " + spec);
          return pre + q + "data:text/javascript,export default function Missing(){return null;}" + q;
        }
        return pre + q + "@app/" + hit + q;
      }
      return pre + q + bare(spec) + q;
    });
  }

  try {
    window.__CA_ENV__ = { MODE: "development", DEV: true, PROD: false, BASE_URL: "/" };
    var done = {}, queue = [entry];
    while (queue.length) {
      var p = queue.shift();
      if (done[p] !== undefined) continue;
      var js = moduleFor(p);
      done[p] = URL.createObjectURL(new Blob([js], { type: "text/javascript" }));
      js.replace(/["']@app\/([^"']+)["']/g, function (m, dep) { if (done[dep] === undefined) queue.push(dep); return m; });
    }
    Object.keys(done).forEach(function (p) { imports["@app/" + p] = done[p]; });
    var map = document.createElement("script");
    map.type = "importmap";
    map.textContent = JSON.stringify({ imports: imports });
    document.head.appendChild(map);

    var start = document.createElement("script");
    start.type = "module";
    start.textContent =
      "import('@app/" + entry + "').catch(function(e){" +
      "var el=document.getElementById('ca-error');el.style.display='block';" +
      "el.textContent='Preview runtime error: '+(e&&(e.stack||e.message)||e);});";
    document.body.appendChild(start);

    if (missingModules.length) {
      show("Missing local imports in generated project:\n- " + missingModules.join("\n- "));
    }
    setTimeout(function () {
      var rootEl = document.getElementById("root") || document.getElementById("app");
      var errEl = document.getElementById("ca-error");
      if (rootEl && !rootEl.innerHTML.trim() && errEl.style.display === "none") {
        show("Preview mounted an empty page. Check DevTools Console for module or API errors.");
      }
    }, 3500);
  } catch (e) {
    show(e && (e.stack || e.message) || String(e));
  }
})();`;

function buildDocument(rawFiles) {
  const files = rawFiles.map(f => ({ path: norm(f.filePath || f.path), content: f.fileContent ?? f.content ?? "" }));
  const index = pickIndex(files);
  if (!index) return { error: "No index.html found. Live preview needs a web frontend with an index.html." };

  const root = index.path.includes("/") ? index.path.slice(0, index.path.lastIndexOf("/")) : "";
  const byPath = Object.fromEntries(files.map(f => [f.path, f.content]));
  const inRoot = href => norm((root ? root + "/" : "") + String(href).replace(/^\.?\//, ""));
  const isLocal = href => href && !/^(https?:)?\/\//i.test(href) && !href.startsWith("data:");

  let deps = {};
  try {
    const pkgRaw = byPath[inRoot("package.json")];
    if (pkgRaw) deps = { ...(JSON.parse(pkgRaw).dependencies || {}) };
  } catch { /* ignore malformed package.json */ }

  let html = index.content;
  html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, tag => {
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    const css = isLocal(href) ? byPath[inRoot(href)] : undefined;
    return css === undefined ? tag : `<style>${css}</style>`;
  });

  const usesTailwind = files.some(f => /@tailwind\s+(base|components|utilities)/.test(f.content));
  if (usesTailwind && !/cdn\.tailwindcss\.com/i.test(html)) {
    html = html.replace(/<\/head>/i, `<script src="https://cdn.tailwindcss.com"></script></head>`);
  }

  let entry = null;
  let declaredEntry = null;
  html = html.replace(/<script\b([^>]*)src=["']([^"']+)["']([^>]*)><\/script>/gi, (tag, pre, src, post) => {
    if (!isLocal(src)) return tag;
    const path = inRoot(src);
    if (/type=["']module["']/i.test(pre + post)) {
      declaredEntry = path;
      if (byPath[path] !== undefined) { entry = path; return ""; }
      const alt = ["", ".jsx", ".tsx", ".js", ".ts"].map(e => path.replace(/\.(jsx?|tsx?)$/i, "") + e).find(p => byPath[p] !== undefined);
      if (alt) { entry = alt; return ""; }
      return "";
    }
    return byPath[path] === undefined ? tag : `<script>${byPath[path].replace(/<\/script/gi, "<\\/script")}</script>`;
  });

  if (!entry) {
    const fallbackEntry = ["src/main.jsx", "src/main.tsx", "src/index.jsx", "src/index.js", "main.jsx"]
      .map(inRoot)
      .find(p => byPath[p] !== undefined);
    if (fallbackEntry) entry = fallbackEntry;
    else if (/id=["'](root|app)["']/i.test(html)) {
      return {
        error: `Found ${index.path}, but no runnable frontend entry was generated (expected ${declaredEntry || inRoot("src/main.jsx")}).`
      };
    }
  }

  const payload = JSON.stringify({ files: byPath, root, entry, deps }).replace(/</g, "\\u003c");
  const shell = `<div id="ca-error" style="display:none;position:fixed;inset:auto 8px 8px 8px;z-index:2147483647;max-height:45%;overflow:auto;background:#1f1020;color:#ffb4c0;font:12px/1.5 ui-monospace,monospace;padding:10px 12px;border-radius:8px;white-space:pre-wrap"></div>`;
  const runtime = entry
    ? `<script type="application/json" id="ca-files">${payload}</script>
       <script src="https://unpkg.com/@babel/standalone@7.26.4/babel.min.js"></script>
       <script>${RUNTIME}</script>`
    : "";

  const doc = /<\/body>/i.test(html)
    ? html.replace(/<\/body>/i, `${shell}${runtime}</body>`)
    : `${html}${shell}${runtime}`;
  return { doc, entry, indexPath: index.path };
}

export default function LivePreview({ files, liveUrl, onClose }) {
  const [nonce, setNonce] = useState(0);
  const [mode, setMode] = useState("workspace");
  const built = useMemo(() => buildDocument(files || []), [files, nonce]);

  return (
    <aside className="live-preview">
      <header>
        <MonitorPlay size={16} />
        <b>Live preview</b>
        <div className="live-preview-tabs" role="tablist">
          <button type="button" className={mode === "workspace" ? "active" : ""} onClick={() => setMode("workspace")}>Workspace</button>
          <button type="button" className={mode === "deployed" ? "active" : ""} onClick={() => setMode("deployed")} disabled={!liveUrl}>Deployed</button>
        </div>
        <button type="button" className="ws-icon-button" onClick={() => setNonce(n => n + 1)} title="Reload preview"><RefreshCw size={14} /></button>
        {mode === "deployed" && liveUrl && (
          <a className="ws-icon-button" href={liveUrl} target="_blank" rel="noopener noreferrer" title="Open in new tab"><ExternalLink size={14} /></a>
        )}
        <button type="button" className="ws-icon-button" onClick={onClose} title="Close preview"><X size={15} /></button>
      </header>

      {mode === "deployed" ? (
        <iframe title="Deployed site" src={liveUrl} sandbox="allow-scripts allow-forms allow-popups" />
      ) : built.error ? (
        <div className="live-preview-empty">{built.error}</div>
      ) : (
        <>
          <small className="live-preview-meta">
            {built.indexPath}{built.entry ? ` → ${built.entry}` : " (static)"} · saved files only · API calls need the backend running
          </small>
          {/* No allow-same-origin: project code runs in an opaque origin. */}
          <iframe key={nonce} title="Workspace preview" srcDoc={built.doc} sandbox="allow-scripts allow-forms allow-modals allow-popups" />
        </>
      )}
    </aside>
  );
}