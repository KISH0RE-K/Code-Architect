import React from "react";
export default function PageHeader({ title, description, action }) {
  return <div className="page-head"><div><small className="eyebrow">CODE ARCHITECT</small><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}
