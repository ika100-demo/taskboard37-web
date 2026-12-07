import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const task = (title: string, due: string | null = null) => ({
  id: crypto.randomUUID(),
  title,
  due_date: due,
  created_at: "2026-12-07T10:00:00.000000Z",
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const fetchMock = vi.fn();

async function api() {
  return await import("@/lib/tasks/api");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_URL", "http://api.test");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("listTasks", () => {
  it("AC-001.1 returns the tasks in the order the API sent them, from GET API_URL/tasks", async () => {
    const tasks = [task("B", "2027-01-02"), task("A"), task("C", "2027-03-04")];
    fetchMock.mockResolvedValue(json(200, tasks));
    const { listTasks } = await api();
    const result = await listTasks();
    expect(result).toEqual({ ok: true, tasks });
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://api.test/tasks");
  });

  it("AC-001.2 returns an empty list for []", async () => {
    fetchMock.mockResolvedValue(json(200, []));
    const { listTasks } = await api();
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });

  it("AC-001.6 maps 503 to a load failure", async () => {
    fetchMock.mockResolvedValue(json(503, { detail: "Task storage unavailable" }));
    const { listTasks } = await api();
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 maps an unlisted status to a load failure", async () => {
    fetchMock.mockResolvedValue(json(500, { detail: "boom" }));
    const { listTasks } = await api();
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 maps a wrongly shaped or non-JSON body to a load failure", async () => {
    const { listTasks } = await api();
    fetchMock.mockResolvedValueOnce(json(200, { tasks: [] }));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockResolvedValueOnce(json(200, [{ id: "x", title: 5 }]));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 200 }));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 maps a refused connection and a timeout to a load failure", async () => {
    const { listTasks } = await api();
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockRejectedValueOnce(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 treats a missing API_URL as a load failure without calling fetch", async () => {
    vi.stubEnv("API_URL", "");
    const { listTasks } = await api();
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.6 sends no-store requests with an abort signal and never retries", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const { listTasks } = await api();
    await listTasks();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("AC-001.6 limits the request to 3 seconds", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockResolvedValue(json(200, []));
    const { listTasks } = await api();
    await listTasks();
    expect(timeout).toHaveBeenCalledWith(3000);
    timeout.mockRestore();
  });
});

describe("createTask", () => {
  it("AC-001.7 limits the request to 3 seconds", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockResolvedValue(json(201, task("Buy milk")));
    const { createTask } = await api();
    await createTask({ title: "Buy milk", due_date: null });
    expect(timeout).toHaveBeenCalledWith(3000);
    timeout.mockRestore();
  });

  it("AC-001.5 treats a 422 whose detail is not a non-empty array as unavailable", async () => {
    const { createTask } = await api();
    const unavailable = { ok: false, kind: "unavailable" };
    fetchMock.mockResolvedValueOnce(json(422, { detail: [] }));
    expect(await createTask({ title: "x", due_date: null })).toEqual(unavailable);
    fetchMock.mockResolvedValueOnce(json(422, { detail: "bad" }));
    expect(await createTask({ title: "x", due_date: null })).toEqual(unavailable);
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 422 }));
    expect(await createTask({ title: "x", due_date: null })).toEqual(unavailable);
  });

  it("AC-001.5 treats a 201 with a due_date of the wrong type as unavailable", async () => {
    fetchMock.mockResolvedValue(json(201, { ...task("x"), due_date: 20270115 }));
    const { createTask } = await api();
    expect(await createTask({ title: "x", due_date: null })).toEqual({ ok: false, kind: "unavailable" });
  });

  it("AC-001.3 posts exactly title and due_date as JSON and returns the created task", async () => {
    const created = task("Buy milk", "2027-01-15");
    fetchMock.mockResolvedValue(json(201, created));
    const { createTask } = await api();
    const result = await createTask({ title: "Buy milk", due_date: "2027-01-15" });
    expect(result).toEqual({ ok: true, task: created });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toBe("http://api.test/tasks");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toContain("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ title: "Buy milk", due_date: "2027-01-15" });
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("AC-001.3 sends an empty due date as null", async () => {
    fetchMock.mockResolvedValue(json(201, task("Buy milk")));
    const { createTask } = await api();
    await createTask({ title: "Buy milk", due_date: null });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(init.body as string)).toEqual({ title: "Buy milk", due_date: null });
  });

  it("AC-001.5 maps a 422 with loc ending in title to invalid title", async () => {
    fetchMock.mockResolvedValue(json(422, { detail: [{ type: "x", loc: ["body", "title"], msg: "bad" }] }));
    const { createTask } = await api();
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      ok: false,
      kind: "invalid",
      fields: { title: true },
    });
  });

  it("AC-001.5 maps a 422 with loc ending in due_date to invalid due_date", async () => {
    fetchMock.mockResolvedValue(json(422, { detail: [{ type: "x", loc: ["body", "due_date"], msg: "bad" }] }));
    const { createTask } = await api();
    expect(await createTask({ title: "x", due_date: "2027-02-30" })).toEqual({
      ok: false,
      kind: "invalid",
      fields: { due_date: true },
    });
  });

  it("AC-001.5 sets both fields when both are named", async () => {
    fetchMock.mockResolvedValue(
      json(422, {
        detail: [
          { type: "x", loc: ["body", "title"], msg: "bad" },
          { type: "y", loc: ["body", "due_date"], msg: "bad" },
        ],
      }),
    );
    const { createTask } = await api();
    expect(await createTask({ title: "x", due_date: "nope" })).toEqual({
      ok: false,
      kind: "invalid",
      fields: { title: true, due_date: true },
    });
  });

  it("AC-001.7 treats a 422 naming neither field as unavailable", async () => {
    fetchMock.mockResolvedValue(json(422, { detail: [{ type: "x", loc: ["body", "other"], msg: "bad" }] }));
    const { createTask } = await api();
    expect(await createTask({ title: "x", due_date: null })).toEqual({ ok: false, kind: "unavailable" });
  });

  it("AC-001.7 maps 503, other statuses, bad 201 bodies, refused connections and timeouts to unavailable", async () => {
    const { createTask } = await api();
    const unavailable = { ok: false, kind: "unavailable" };
    fetchMock.mockResolvedValueOnce(json(503, { detail: "Task storage unavailable" }));
    expect(await createTask({ title: "x", due_date: null })).toEqual(unavailable);
    fetchMock.mockResolvedValueOnce(json(500, {}));
    expect(await createTask({ title: "x", due_date: null })).toEqual(unavailable);
    fetchMock.mockResolvedValueOnce(json(201, { nope: true }));
    expect(await createTask({ title: "x", due_date: null })).toEqual(unavailable);
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await createTask({ title: "x", due_date: null })).toEqual(unavailable);
    fetchMock.mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"));
    expect(await createTask({ title: "x", due_date: null })).toEqual(unavailable);
  });

  it("AC-001.7 never retries a failed create and treats a missing API_URL as unavailable", async () => {
    const { createTask } = await api();
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await createTask({ title: "x", due_date: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockClear();
    vi.stubEnv("API_URL", "");
    expect(await createTask({ title: "x", due_date: null })).toEqual({ ok: false, kind: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
