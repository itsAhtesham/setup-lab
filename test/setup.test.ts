import { test } from "node:test";
import assert from "node:assert/strict";
import { applyEvent, sessions } from "../src/server/sessions.js";
import { setup } from "../src/shared/protocol.js";
import { installer, evaluate } from "../src/agent/tools.js";

const input = setup.parse({
  name: "test",
  os: "either",
  requirements: [{ tool: "git", minimum: "2.30.0" }],
});
test("rejects arbitrary command names and duplicate requirements", () => {
  for (const requirements of [
    [{ tool: "shell", minimum: "1.0.0" }],
    [...input.requirements, ...input.requirements],
  ]) {
    assert.equal(setup.safeParse({ ...input, requirements }).success, false);
  }
});
test("version comparison handles missing patch and invalid output", () => {
  const requirement = input.requirements[0]!;
  assert.equal(evaluate(requirement, "git version 2.9.1").status, "outdated");
  assert.equal(evaluate(requirement, "git version 2.30").status, "ready");
  assert.equal(evaluate(requirement, "unknown").status, "error");
  assert.deepEqual(installer("go", "linux"), [
    "sudo",
    "apt-get",
    "install",
    "golang-go",
  ]);
  assert.deepEqual(installer("go", "darwin"), ["brew", "install", "go"]);
});
test("a session can only be claimed once and cannot finish with invented status", async (t) => {
  const store = await sessions();
  t.after(() => store.close());
  const { id } = await store.create(input);
  const take = () =>
    store.update(
      id,
      null,
      (s) => {
        s.status = "checking";
        return true;
      },
      "token",
    );
  const attempts = await Promise.all([take(), take()]);
  assert.equal(attempts.filter(Boolean).length, 1);
  assert.equal(await store.update(id, "wrong", () => true), null);
  const s = attempts.find(Boolean)!;
  assert.equal(applyEvent(s, { type: "finish", reason: "done" }), false);
  assert.equal(
    applyEvent(s, {
      type: "checked",
      results: [{ tool: "git", version: "1.0.0", status: "ready" }],
    }),
    false,
  );
  assert.ok(
    applyEvent(s, {
      type: "checked",
      results: [{ tool: "git", version: "2.40.0", status: "ready" }],
    }),
  );
  assert.ok(applyEvent(s, { type: "finish", reason: "done" }));
  assert.equal(s.status, "ready");
  assert.equal(applyEvent(s, { type: "finish", reason: "stopped" }), false);
});
