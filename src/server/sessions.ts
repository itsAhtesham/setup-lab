import { PGlite } from "@electric-sql/pglite";
import { randomBytes, createHash } from "node:crypto";
import { gte } from "semver";
import type { Event, Session, Setup } from "../shared/protocol.js";

export const secret = () => randomBytes(16).toString("hex");
export const digest = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");
export function applyEvent(session: Session, event: Event) {
  if (session.status !== "checking" || session.events.length >= 40)
    return false;
  const requirements = session.requirements;
  if (event.type === "checked") {
    if (event.results.length !== requirements.length) return false;
    for (const [index, r] of event.results.entries()) {
      const req = requirements[index];
      if (!req || req.tool !== r.tool) return false;
      if (
        r.version
          ? r.status !== (gte(r.version, req.minimum) ? "ready" : "outdated")
          : !["missing", "error"].includes(r.status)
      )
        return false;
    }
    session.results = event.results;
  } else if (event.type === "finish") {
    if (event.reason === "done") {
      if (!session.results.length) return false;
      session.status = session.results.every((r) => r.status === "ready")
        ? "ready"
        : "incomplete";
    } else session.status = event.reason;
  } else if (
    !session.results.some((r) => r.tool === event.tool && r.status !== "ready")
  )
    return false;
  session.events.push(event);
  return true;
}

type Row = { data: Session; token: string | null };
export async function sessions(directory?: string) {
  const db = new PGlite(directory);
  await db.exec(
    "CREATE TABLE IF NOT EXISTS sessions (id text primary key, created timestamptz default now(), token text, data jsonb not null)",
  );
  function expire(data: Session) {
    if (
      ["waiting", "checking"].includes(data.status) &&
      Date.parse(data.expires) <= Date.now()
    )
      data.status = "expired";
    return data;
  }
  return {
    async create(input: Setup) {
      const data: Session = {
        ...input,
        id: secret(),
        expires: new Date(Date.now() + 3600000).toISOString(),
        system: null,
        results: [],
        events: [],
        status: "waiting",
      };
      await db.query("INSERT INTO sessions(id,data) VALUES($1,$2)", [
        data.id,
        JSON.stringify(data),
      ]);
      return data;
    },
    async list() {
      const { rows } = await db.query<Row>(
        "SELECT data FROM sessions ORDER BY created DESC LIMIT 50",
      );
      return rows.map((row) => expire(row.data));
    },
    // Serialize claims and event updates so two terminals cannot claim the same setup.
    async update(
      id: string,
      token: string | null,
      change: (data: Session) => boolean,
      newToken?: string,
    ) {
      return db.transaction(async (tx) => {
        const row = (
          await tx.query<Row>(
            "SELECT data,token FROM sessions WHERE id=$1 FOR UPDATE",
            [id],
          )
        ).rows[0];
        if (
          !row ||
          row.token !== token ||
          expire(row.data).status === "expired" ||
          !change(row.data)
        )
          return null;
        await tx.query("UPDATE sessions SET data=$1,token=$2 WHERE id=$3", [
          JSON.stringify(row.data),
          newToken ?? token,
          id,
        ]);
        return row.data;
      });
    },
    close: () => db.close(),
  };
}
