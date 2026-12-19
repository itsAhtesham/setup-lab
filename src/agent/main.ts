import { release } from "node:os";
import { createInterface } from "node:readline/promises";
import { catalog, type Tool } from "../shared/catalog.js";
import { claim, suggestion, type Event } from "../shared/protocol.js";
import { check, install, installer } from "./tools.js";

async function main() {
  const [base, id] = process.argv.slice(2);
  if (!base || !id) throw Error("Use the command from the dashboard.");
  const platform = process.platform;
  if (platform !== "darwin" && platform !== "linux")
    throw Error("Requires macOS or Linux.");
  let token = "";
  async function post(action: string, body: unknown): Promise<unknown> {
    const response = await fetch(base + "/api/setup/" + id + "/" + action, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok)
      throw Error(
        "Request failed (" +
          response.status +
          "). Check the session on the dashboard.",
      );
    return response.json();
  }
  const send = (event: Event) => post("events", event);
  const ask = async (prompt: string) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      return (await rl.question(prompt)).trim().toLowerCase();
    } finally {
      rl.close();
    }
  };
  console.log("Laptop setup · " + base);
  console.log(
    "Shares OS, architecture, tool versions and step outcomes. No shell output is uploaded.",
  );
  if (!["", "y", "yes"].includes(await ask("Continue? [Y/n] "))) return;
  const session = claim.parse(
    await post("claim", { platform, arch: process.arch, release: release() }),
  );
  token = session.token;
  const { setup } = session;
  if (setup.os !== "either" && setup.os !== platform) {
    await send({ type: "finish", reason: "unsupported" });
    console.log("This setup requires " + setup.os);
    return;
  }
  const attempted = new Set<Tool>();
  let ai =
    session.ai &&
    (await ask(
      "Send OS, requirements and unmet tool versions to OpenAI for guidance? Type yes to enable: ",
    )) === "yes";
  while (true) {
    const results = await Promise.all(setup.requirements.map(check));
    await send({ type: "checked", results });
    console.table(
      results.map((r, i) => ({
        ...r,
        minimum: setup.requirements[i]?.minimum,
      })),
    );
    const pending = results.filter(
      (r) => r.status !== "ready" && !attempted.has(r.tool),
    );
    let next = pending[0]?.tool;
    if (!next) break;
    if (ai) {
      try {
        const step = suggestion.parse(
          await post("turn", { remaining: pending.map((r) => r.tool) }),
        );
        if (pending.some((r) => r.tool === step.tool)) {
          next = step.tool;
          console.log("AI: " + step.why.replace(/[^ -~]/g, " "));
        }
      } catch {
        ai = false;
        console.log("Using local installation hints.");
      }
    }
    attempted.add(next);
    const command = installer(next, platform);
    console.log(catalog[next].hint);
    if (!command) continue;
    console.log("Proposed command: " + command.join(" "));
    const answer = await ask("Type run, recheck, stop or Enter to skip: ");
    if (answer === "stop") {
      await send({ type: "finish", reason: "stopped" });
      return;
    }
    if (answer === "recheck") continue;
    if (answer !== "run") {
      await send({ type: "install", tool: next, outcome: "skipped" });
      continue;
    }
    await send({ type: "install", tool: next, outcome: "started" });
    const ok = await install(command);
    await send({
      type: "install",
      tool: next,
      outcome: ok ? "success" : "failed",
    });
  }
  await send({ type: "finish", reason: "done" });
  console.log("Checks complete. See the dashboard for results.");
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Setup failed");
  process.exitCode = 1;
});
