import { useState } from "react";
import type { Session } from "../shared/protocol.js";
import { catalog } from "../shared/catalog.js";

export function SessionPanel({ session: s }: { session: Session }) {
  const [message, setMessage] = useState("Copy command");
  const url = location.origin + "/api/setup/" + s.id;
  const command = "curl -fsS " + url + " | bash";
  return (
    <>
      <div className="between">
        <h2>{s.name}</h2>
        <mark>{s.status}</mark>
      </div>
      {s.status === "waiting" && (
        <>
          <p>
            Run this in a terminal on this computer. The agent asks before
            installing each tool.
          </p>
          <pre>{command}</pre>
          <div className="between">
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(command);
                  setMessage("Copied ✓");
                } catch {
                  setMessage("Select the text above");
                }
              }}
            >
              {message}
            </button>
            <a href={url} target="_blank" rel="noreferrer">
              Inspect script ↗
            </a>
          </div>
          <p className="muted">
            Single use · Expires at {new Date(s.expires).toLocaleTimeString()}
          </p>
        </>
      )}
      {s.system && (
        <p>
          {s.system.platform} {s.system.release} · {s.system.arch}
        </p>
      )}
      {s.status === "unsupported" && <p>This session requires {s.os}.</p>}
      <h3>Tool checks</h3>
      {s.requirements.map((req) => {
        const r = s.results.find((row) => row.tool === req.tool);
        return (
          <div className="result" key={req.tool}>
            <b>{catalog[req.tool].label}</b>
            <code>≥ {req.minimum}</code>
            <span>{r?.version ?? "—"}</span>
            <small className={r?.status}>{r?.status ?? "pending"}</small>
          </div>
        );
      })}
      <h3>Activity</h3>
      {!s.events.length && <p>Waiting for the first check.</p>}
      {s.events.map((e, i) => (
        <p key={i} className="activity">
          {e.type === "install"
            ? catalog[e.tool].label + " installation · " + e.outcome
            : e.type === "checked"
              ? "Checked " + e.results.length + " tools"
              : "Session ended · " + s.status}
        </p>
      ))}
    </>
  );
}
