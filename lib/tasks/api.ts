import { logger } from "@/lib/logger";

export type Task = { id: string; title: string; due_date: string | null; created_at: string };
export type ListTasksResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateTaskResult =
  | { ok: true; task: Task }
  | { ok: false; kind: "invalid"; fields: { title?: true; due_date?: true } }
  | { ok: false; kind: "unavailable" };

type Op = "list" | "create";
type Reason = "status" | "body" | "timeout" | "unreachable";
type Outcome = { response: Response } | { failed: true };

const TIMEOUT_MS = 3000;

function isTask(value: unknown): value is Task {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    typeof v.created_at === "string" &&
    (v.due_date === null || typeof v.due_date === "string")
  );
}

function warn(op: Op, reason: Reason, status?: number): void {
  logger.warn("task api request failed", status === undefined ? { op, reason } : { op, reason, status });
}

async function request(op: Op, init: RequestInit): Promise<Outcome> {
  const base = (process.env.API_URL ?? "").replace(/\/+$/, "");
  if (!base) {
    logger.error("API_URL is not set", { op });
    return { failed: true };
  }
  try {
    const response = await fetch(`${base}/tasks`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { response };
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    warn(op, timedOut ? "timeout" : "unreachable");
    return { failed: true };
  }
}

async function readJson(response: Response): Promise<{ ok: true; body: unknown } | { ok: false }> {
  try {
    return { ok: true, body: await response.json() };
  } catch {
    return { ok: false };
  }
}

export async function listTasks(): Promise<ListTasksResult> {
  const outcome = await request("list", { method: "GET" });
  if ("failed" in outcome) return { ok: false };
  const { response } = outcome;
  if (response.status !== 200) {
    warn("list", "status", response.status);
    return { ok: false };
  }
  const parsed = await readJson(response);
  if (!parsed.ok || !Array.isArray(parsed.body) || !parsed.body.every(isTask)) {
    warn("list", "body", response.status);
    return { ok: false };
  }
  return { ok: true, tasks: parsed.body };
}

export async function createTask(input: { title: string; due_date: string | null }): Promise<CreateTaskResult> {
  const unavailable: CreateTaskResult = { ok: false, kind: "unavailable" };
  const outcome = await request("create", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: input.title, due_date: input.due_date }),
  });
  if ("failed" in outcome) return unavailable;
  const { response } = outcome;

  if (response.status === 201) {
    const parsed = await readJson(response);
    if (parsed.ok && isTask(parsed.body)) return { ok: true, task: parsed.body };
    warn("create", "body", response.status);
    return unavailable;
  }

  if (response.status === 422) {
    const parsed = await readJson(response);
    const detail =
      parsed.ok && typeof parsed.body === "object" && parsed.body !== null
        ? (parsed.body as { detail?: unknown }).detail
        : undefined;
    if (Array.isArray(detail) && detail.length > 0) {
      const fields: { title?: true; due_date?: true } = {};
      for (const item of detail) {
        const loc = typeof item === "object" && item !== null ? (item as { loc?: unknown }).loc : undefined;
        const last = Array.isArray(loc) ? loc[loc.length - 1] : undefined;
        if (last === "title") fields.title = true;
        if (last === "due_date") fields.due_date = true;
      }
      if (fields.title || fields.due_date) return { ok: false, kind: "invalid", fields };
    }
    warn("create", "body", response.status);
    return unavailable;
  }

  warn("create", "status", response.status);
  return unavailable;
}
