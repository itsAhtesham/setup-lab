import { useState } from "react";
import { catalog, tools, type Tool } from "../shared/catalog.js";
import type { Setup } from "../shared/protocol.js";

export function SetupForm({
  create,
}: {
  create: (setup: Setup) => Promise<void>;
}) {
  const [selected, setSelected] = useState<Tool[]>(["node", "git", "python"]);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const fields = new FormData(e.currentTarget);
        setBusy(true);
        try {
          await create({
            name: String(fields.get("name")),
            os: fields.get("os") as Setup["os"],
            requirements: selected.map((tool) => ({
              tool,
              minimum: String(fields.get(tool)),
            })),
          });
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>New setup</h2>
      <label>
        Session name
        <input
          required
          name="name"
          defaultValue="Developer laptop"
          maxLength={64}
        />
      </label>
      <label>
        Operating system
        <select name="os">
          <option value="either">Linux or macOS</option>
          <option value="linux">Linux</option>
          <option value="darwin">macOS</option>
        </select>
      </label>
      <div className="between muted">
        <span>Required tools</span>
        <span>Minimum version</span>
      </div>
      {tools.map((tool) => {
        const enabled = selected.includes(tool);
        return (
          <div className="tool between" key={tool}>
            <label>
              <input
                type="checkbox"
                checked={enabled}
                onChange={() =>
                  setSelected(
                    enabled
                      ? selected.filter((t) => t !== tool)
                      : [...selected, tool],
                  )
                }
              />
              {catalog[tool].label}
            </label>
            <input
              aria-label={tool + " minimum"}
              name={tool}
              disabled={!enabled}
              defaultValue={catalog[tool].minimum}
              required
              pattern="[0-9]{1,6}[.][0-9]{1,6}[.][0-9]{1,6}"
              title="Use major.minor.patch"
            />
          </div>
        );
      })}
      <button disabled={!selected.length || busy}>Generate command →</button>
    </form>
  );
}
