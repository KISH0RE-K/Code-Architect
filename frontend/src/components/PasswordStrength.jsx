import React from "react";

// Mirrors the backend policy: 8–128 chars, at least one letter and one digit.
export const passwordPolicyError = value => {
  if (!value || value.length < 8) return "Password must be at least 8 characters.";
  if (value.length > 128) return "Password must be 128 characters or fewer.";
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return "Password must include a letter and a number.";
  return "";
};

const score = value => {
  let points = 0;
  if (value.length >= 8) points++;
  if (value.length >= 12) points++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) points++;
  if (/\d/.test(value)) points++;
  if (/[^A-Za-z0-9]/.test(value)) points++;
  return Math.min(4, points);
};

const LABELS = ["Too weak", "Weak", "Fair", "Good", "Strong"];

export default function PasswordStrength({ value }) {
  if (!value) return null;
  const level = score(value);
  return (
    <div className={`pw-strength level-${level}`} aria-live="polite">
      <div className="pw-strength-bars">{[0, 1, 2, 3].map(i => <i key={i} className={i < level ? "on" : ""} />)}</div>
      <small>{LABELS[level]}</small>
    </div>
  );
}
