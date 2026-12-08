import React from "react";
import { X } from "lucide-react";
import { useApp } from "../context/AppContext";

// Animated SVG marks: the stroke draws itself, then the toast fades out.
function Mark({ type }) {
  if (type === "error") {
    return (
      <svg viewBox="0 0 52 52" className="toast-mark error" aria-hidden="true">
        <circle cx="26" cy="26" r="24" />
        <path d="M17 17 L35 35 M35 17 L17 35" />
      </svg>
    );
  }
  if (type === "warning") {
    return (
      <svg viewBox="0 0 52 52" className="toast-mark warning" aria-hidden="true">
        <circle cx="26" cy="26" r="24" />
        <path d="M26 14 V30 M26 37 V38" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 52 52" className="toast-mark success" aria-hidden="true">
      <circle cx="26" cy="26" r="24" />
      <path d="M15 27 L23 34 L38 18" />
    </svg>
  );
}

const TITLES = { success: "Success", error: "Something went wrong", warning: "Heads up" };

export default function Toast() {
  const { toasts, dismissToast } = useApp();

  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map(item => (
        <div
          key={item.id}
          className={`toast toast-${item.type}`}
          role={item.type === "error" ? "alert" : "status"}
        >
          <Mark type={item.type} />
          <div className="toast-body">
            <b>{TITLES[item.type]}</b>
            <span>{item.message}</span>
          </div>
          <button type="button" className="toast-close" onClick={() => dismissToast(item.id)} aria-label="Dismiss">
            <X size={14} />
          </button>
          <i className="toast-progress" />
        </div>
      ))}
    </div>
  );
}
