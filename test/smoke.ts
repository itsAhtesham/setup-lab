import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const base = "http://127.0.0.1:4188";
const server = spawn(process.execPath, ["dist/server/main.js"], {
  env: { ...process.env, OPENAI_API_KEY: "", PORT: "4188", TEMP_DATABASE: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
try {
  const [chunk] = await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit"),
  ]);
  assert.equal(String(chunk).trim(), base);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(9000);
    await page.goto(base);
    await page.getByLabel("git minimum").fill("999.0.0");
    await page.getByText("Generate command").click();
    await page.getByText("Copy command").waitFor();
    const command = await page.locator("pre").innerText();
    assert.match(
      command,
      /^curl -fsS http:\/\/127\.0\.0\.1:4188\/api\/setup\/[a-f0-9]{32} \| bash$/,
    );
    const child = spawn("script", ["-qec", command, "/dev/null"], {
      timeout: 20000,
    });
    child.stdout.on("data", (buf) => {
      process.stdout.write(buf);
      if (/Continue\?|Enter to skip/.test(String(buf))) child.stdin.write("\n");
    });
    const [status] = await once(child, "exit");
    assert.equal(status, 0);
    await page.getByText("Git installation · skipped").waitFor();
    await page.locator("mark").getByText("incomplete").waitFor();
    await page.setViewportSize({ width: 375, height: 800 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}
