import React, { useMemo } from "react";

const MAX_CELLS = 4_000_000; // LCS table cap (~2000 x 2000 lines)

// Line diff via longest common subsequence. Returns [{type: "same"|"add"|"del", text, a, b}].
export function diffLines(oldText, newText) {
  const a = String(oldText ?? "").split("\n");
  const b = String(newText ?? "").split("\n");

  // Trim the shared prefix/suffix first: most edits touch a small region.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }

  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const out = a.slice(0, start).map((text, i) => ({ type: "same", text, a: i + 1, b: i + 1 }));

  if (midA.length * midB.length > MAX_CELLS) {
    // Too big for LCS: show the changed region as a block replacement.
    midA.forEach((text, i) => out.push({ type: "del", text, a: start + i + 1 }));
    midB.forEach((text, i) => out.push({ type: "add", text, b: start + i + 1 }));
  } else {
    const n = midA.length, m = midB.length;
    const table = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        table[i][j] = midA[i] === midB[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
      }
    }
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && midA[i] === midB[j]) {
        out.push({ type: "same", text: midA[i], a: start + i + 1, b: start + j + 1 }); i++; j++;
      } else if (j < m && (i >= n || table[i][j + 1] >= table[i + 1][j])) {
        out.push({ type: "add", text: midB[j], b: start + j + 1 }); j++;
      } else {
        out.push({ type: "del", text: midA[i], a: start + i + 1 }); i++;
      }
    }
  }

  a.slice(endA).forEach((text, k) => out.push({ type: "same", text, a: endA + k + 1, b: endB + k + 1 }));
  return out;
}

/** Unified diff with collapsed unchanged regions (3 lines of context). */
export default function DiffView({ oldText, newText, context = 3 }) {
  const rows = useMemo(() => diffLines(oldText, newText), [oldText, newText]);
  const added = rows.filter(r => r.type === "add").length;
  const removed = rows.filter(r => r.type === "del").length;

  const visible = useMemo(() => {
    const keep = rows.map(() => false);
    rows.forEach((row, index) => {
      if (row.type === "same") return;
      for (let k = Math.max(0, index - context); k <= Math.min(rows.length - 1, index + context); k++) keep[k] = true;
    });
    const result = [];
    let skipped = 0;
    rows.forEach((row, index) => {
      if (keep[index]) {
        if (skipped) result.push({ type: "gap", count: skipped });
        skipped = 0;
        result.push(row);
      } else skipped++;
    });
    if (skipped) result.push({ type: "gap", count: skipped });
    return result;
  }, [rows, context]);

  if (!added && !removed) return <div className="diff-empty">No changes.</div>;

  return (
    <div className="diff-view">
      <div className="diff-stats"><span className="add">+{added}</span><span className="del">−{removed}</span></div>
      <div className="diff-body">
        {visible.map((row, index) => row.type === "gap" ? (
          <div key={index} className="diff-gap">⋯ {row.count} unchanged {row.count === 1 ? "line" : "lines"}</div>
        ) : (
          <div key={index} className={`diff-line ${row.type}`}>
            <span className="diff-num">{row.a ?? ""}</span>
            <span className="diff-num">{row.b ?? ""}</span>
            <span className="diff-sign">{row.type === "add" ? "+" : row.type === "del" ? "−" : " "}</span>
            <code>{row.text || " "}</code>
          </div>
        ))}
      </div>
    </div>
  );
}
