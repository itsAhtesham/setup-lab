import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { coerce, gte } from "semver";
import { catalog, type Tool } from "../shared/catalog.js";
import type { Requirement, Result } from "../shared/protocol.js";

export function evaluate(
  { tool, minimum }: Requirement,
  output: string,
): Result {
  const version = coerce(output)?.version ?? null;
  return {
    tool,
    version,
    status: !version ? "error" : gte(version, minimum) ? "ready" : "outdated",
  };
}
export async function check(req: Requirement): Promise<Result> {
  try {
    const { stdout, stderr } = await promisify(execFile)(
      catalog[req.tool].binary,
      [req.tool === "go" ? "version" : "--version"],
      { timeout: 5000, maxBuffer: 16384 },
    );
    return evaluate(req, stdout || stderr);
  } catch (err) {
    return {
      tool: req.tool,
      version: null,
      status:
        (err as NodeJS.ErrnoException).code === "ENOENT" ? "missing" : "error",
    };
  }
}

export function installer(
  tool: Tool,
  platform: NodeJS.Platform,
): [string, ...string[]] | null {
  if (platform === "darwin") return ["brew", "install", catalog[tool].brew];
  if (platform === "linux")
    return ["sudo", "apt-get", "install", catalog[tool].apt];
  return null;
}

export function install([file, ...args]: [
  string,
  ...string[],
]): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(file, args, {
      stdio: "inherit",
      shell: false,
      timeout: 10 * 60_000,
    });
    child.once("error", () => resolve(false));
    child.once("close", (code) => resolve(code === 0));
  });
}
