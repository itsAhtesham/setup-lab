import express from "express";
import { readFile } from "node:fs/promises";
import OpenAI from "openai";
import { z } from "zod";
import { setup, system, event, suggestion } from "../shared/protocol.js";
import { bootstrap } from "./bootstrap.js";
import { sessions, secret, digest, applyEvent } from "./sessions.js";

const port = Number(process.env.PORT ?? 4188);
const origin = "http://127.0.0.1:" + port;
const store = await sessions(
  process.env.TEMP_DATABASE === "1" ? undefined : ".data",
);
const agent = await readFile("dist/agent.cjs");
const ai = process.env.OPENAI_API_KEY
  ? new OpenAI({ timeout: 18000, maxRetries: 0 })
  : null;
const app = express();
app.use((req, res, next) => {
  if (
    req.headers.host !== new URL(origin).host ||
    (req.headers.origin && req.headers.origin !== origin)
  )
    return res.sendStatus(403);
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "12kb" }));
app.get("/api/setup", async (_, res) => {
  res.json({ sessions: await store.list(), ai: !!ai });
});
app.post("/api/setup", async (req, res) => {
  const input = setup.safeParse(req.body);
  if (!input.success) return res.sendStatus(400);
  res.status(201).json(await store.create(input.data));
});
app.param("id", (_req, res, next, id: string) =>
  /^[a-f0-9]{32}$/.test(id) ? next() : res.sendStatus(400),
);
app.get("/api/setup/:id", (req, res) =>
  res.type("text/plain").send(bootstrap(origin, req.params.id, digest(agent))),
);
app.get("/api/setup/:id/agent.cjs", (_, res) =>
  res.type("text/plain").send(agent),
);
app.post("/api/setup/:id/claim", async (req, res) => {
  const info = system.safeParse(req.body);
  if (!info.success) return res.sendStatus(400);
  const token = secret();
  const session = await store.update(
    req.params.id,
    null,
    (data) => {
      if (data.status !== "waiting") return false;
      data.system = info.data;
      data.status = "checking";
      return true;
    },
    digest("Bearer " + token),
  );
  if (!session) return res.sendStatus(409);
  res.json({ token, setup: setup.parse(session), ai: !!ai });
});
app.post("/api/setup/:id/events", async (req, res) => {
  const input = event.safeParse(req.body);
  if (!input.success) return res.sendStatus(400);
  const session = await store.update(
    req.params.id,
    digest(req.headers.authorization ?? ""),
    (data) => applyEvent(data, input.data),
  );
  if (!session) return res.sendStatus(409);
  res.json({ status: session.status });
});
app.post("/api/setup/:id/turn", async (req, res) => {
  if (!ai) return res.sendStatus(503);
  const input = z
    .object({ remaining: z.array(suggestion.shape.tool).min(1).max(5) })
    .safeParse(req.body);
  if (!input.success) return res.sendStatus(400);
  const session = await store.update(
    req.params.id,
    digest(req.headers.authorization ?? ""),
    (data) => data.status === "checking",
  );
  if (!session) return res.sendStatus(403);
  const candidates = session.results.filter(
    (r) => input.data.remaining.includes(r.tool) && r.status !== "ready",
  );
  if (!candidates.length) return res.sendStatus(400);
  const response = await ai.responses.create({
    model: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
    store: false,
    instructions:
      "Pick one tool to install first. Explain why in one short sentence without commands. Return JSON with keys tool and why.",
    input: JSON.stringify({
      candidates,
      requirements: session.requirements,
      os: session.system?.platform,
    }),
    text: { format: { type: "json_object" } },
    max_output_tokens: 200,
  });
  res.json(suggestion.parse(JSON.parse(response.output_text)));
});
app.use(express.static("dist/web"));
app.get("/", (_, res) =>
  res.sendFile("src/web/index.html", { root: process.cwd() }),
);
const handleError: express.ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err instanceof Error ? err.name : "Request failed");
  res.sendStatus(500);
};
app.use(handleError);
app.listen(port, "127.0.0.1", () => console.log(origin));
