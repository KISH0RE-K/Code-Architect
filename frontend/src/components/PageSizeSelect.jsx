import React, { useState } from "react";
import { Rows3 } from "lucide-react";

export const PAGE_SIZE_OPTIONS = [4, 8, 16, "all"];

// Remembers the chosen page size per list in localStorage.
export function usePageSize(storageKey, fallback = 8) {
  const [value, setValue] = useState(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved === "all") return "all";
    const number = Number(saved);
    return PAGE_SIZE_OPTIONS.includes(number) ? number : fallback;
  });
  const update = next => {
    localStorage.setItem(storageKey, String(next));
    setValue(next);
  };
  return [value, update];
}

// "all" resolves to the full list length (at least 1 so page math stays valid).
export const resolvePageSize = (value, total) => (value === "all" ? Math.max(1, total) : value);

export default function PageSizeSelect({ value, onChange, className = "" }) {
  return (
    <label className={`page-size-select ${className}`} title="Projects per page">
      <Rows3 size={15} />
      <select
        value={String(value)}
        onChange={event => onChange(event.target.value === "all" ? "all" : Number(event.target.value))}
        aria-label="Projects per page"
      >
        {PAGE_SIZE_OPTIONS.map(option => (
          <option key={option} value={String(option)}>
            {option === "all" ? "All on one page" : `${option} per page`}
          </option>
        ))}
      </select>
    </label>
  );
}
