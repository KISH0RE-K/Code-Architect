import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/**
 * Password input with exactly one visibility toggle that controls only this field.
 * The browser's own reveal icon is hidden in global.css for `.has-password-toggle`.
 *
 * Props: `wrapperClassName` / `toggleClassName` pick the existing style set
 * (auth: "password-field", settings: "credential-input-wrap"), `icon` is an optional
 * leading element, `label` names the field for screen readers; all other props go to <input>.
 */
export default function PasswordInput({
  wrapperClassName = "password-field",
  toggleClassName = "",
  icon = null,
  label = "password",
  iconSize = 16,
  ...inputProps
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`${wrapperClassName} has-password-toggle`}>
      {icon}
      <input {...inputProps} type={visible ? "text" : "password"} />
      <button
        type="button"
        className={toggleClassName}
        onClick={() => setVisible(v => !v)}
        onMouseDown={event => event.preventDefault()}
        aria-label={visible ? `Hide ${label}` : `Show ${label}`}
        aria-pressed={visible}
      >
        {visible ? <EyeOff size={iconSize} /> : <Eye size={iconSize} />}
      </button>
    </div>
  );
}
