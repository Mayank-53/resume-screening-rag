import React from "react";

export default function LoadingSpinner({ label = "Loading..." }) {
  return (
    <div className="row" style={{ justifyContent: "center", marginTop: 10 }}>
      <div className="spinner" aria-hidden="true" />
      <div className="muted" style={{ fontWeight: 700 }}>
        {label}
      </div>
    </div>
  );
}

