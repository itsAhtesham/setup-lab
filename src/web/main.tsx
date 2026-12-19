import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import type { Session, Setup } from "../shared/protocol.js";
import { SetupForm } from "./SetupForm.js";
import { SessionPanel } from "./SessionPanel.js";
import "./style.css";

function App() {
  const [list, setList] = useState<Session[]>([]);
  const [id, select] = useState("");
  const [ai, setAI] = useState(false);
  const [error, warn] = useState("");
  const current = list.find((s) => s.id === id) ?? list[0];
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/setup");
        if (!response.ok) throw Error();
        const data: { sessions: Session[]; ai: boolean } =
          await response.json();
        if (active) {
          setList(data.sessions);
          setAI(data.ai);
        }
      } catch {
        if (active) warn("Connection failed. Check the server and reload.");
      }
    }
    void refresh();
    const timer = setInterval(refresh, 1800);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  async function create(input: Setup) {
    try {
      const response = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw Error();
      const s: Session = await response.json();
      setList((old) => [s, ...old.filter((row) => row.id !== s.id)]);
      select(s.id);
      warn("");
    } catch {
      warn("Could not create setup. Check the name and versions.");
    }
  }
  return (
    <main>
      <header className="between">
        <strong>
          <i>›_</i> Setup Lab
        </strong>
        <small>● {ai ? "AI guidance" : "Local guidance"}</small>
      </header>
      <h1>Laptop setup</h1>
      <p>
        Define the tools a project needs, then check this machine from the
        terminal.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="layout">
        <SetupForm create={create} />
        <article>
          {current ? (
            <SessionPanel key={current.id} session={current} />
          ) : (
            <>
              <h2>Run your first check</h2>
              <pre>
                $ node --version{"\n"}$ git --version{"\n"}$ python3 --version
              </pre>
              <h3>1 &nbsp; Choose requirements</h3>
              <p>Select tools and the oldest version your project supports.</p>
              <h3>2 &nbsp; Generate a command</h3>
              <p>Copy the one-time command and run it in your terminal.</p>
              <h3>3 &nbsp; Review results</h3>
              <p>
                See installed versions here. You can skip any proposed
                installation.
              </p>
            </>
          )}
        </article>
      </div>
      {!!list.length && (
        <>
          <h3>Session history</h3>
          {list.map((s) => (
            <button
              className="history between"
              key={s.id}
              onClick={() => select(s.id)}
            >
              {s.name} · {s.id.slice(0, 6)}
              <span>{s.status}</span>
            </button>
          ))}
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
