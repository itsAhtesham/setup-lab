import { z } from "zod";
import { tools } from "./catalog.js";

const tool = z.enum(tools);
const version = z.string().regex(/^(0|[1-9]\d{0,5})(\.(0|[1-9]\d{0,5})){2}$/);
export const requirements = z
  .array(z.object({ tool, minimum: version }))
  .min(1)
  .max(5)
  .refine((list) => new Set(list.map((r) => r.tool)).size === list.length);
export type Requirement = z.infer<typeof requirements>[number];
export const setup = z.object({
  name: z.string().trim().min(1).max(64),
  os: z.enum(["either", "linux", "darwin"]),
  requirements,
});
export type Setup = z.infer<typeof setup>;
export const system = z.object({
  platform: z.enum(["linux", "darwin"]),
  arch: z.string().regex(/^[a-z0-9]{1,20}$/),
  release: z.string().max(100),
});
export const result = z.object({
  tool,
  version: version.nullable(),
  status: z.enum(["ready", "outdated", "missing", "error"]),
});
export type Result = z.infer<typeof result>;
export const event = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("checked"),
    results: z.array(result).min(1).max(5),
  }),
  z.object({
    type: z.literal("install"),
    tool,
    outcome: z.enum(["skipped", "started", "success", "failed"]),
  }),
  z.object({
    type: z.literal("finish"),
    reason: z.enum(["done", "stopped", "unsupported"]),
  }),
]);
export type Event = z.infer<typeof event>;
export const claim = z.object({ token: z.string(), setup, ai: z.boolean() });
export const suggestion = z.object({ tool, why: z.string().max(300) });
export type Session = Setup & {
  id: string;
  status:
    | "waiting"
    | "checking"
    | "ready"
    | "incomplete"
    | "unsupported"
    | "stopped"
    | "expired";
  system: z.infer<typeof system> | null;
  results: Result[];
  events: Event[];
  expires: string;
};
