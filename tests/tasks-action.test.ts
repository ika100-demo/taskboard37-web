import { beforeEach, describe, expect, it, vi } from "vitest";

const createTask = vi.fn();
const revalidatePath = vi.fn();

vi.mock("@/lib/tasks/api", () => ({ createTask, listTasks: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));

const idle = { status: "idle" } as const;

function form(title: string | null, due?: string | null) {
  const fd = new FormData();
  if (title !== null) fd.set("title", title);
  if (due !== undefined && due !== null) fd.set("due_date", due);
  return fd;
}

async function run(prev: unknown, fd: FormData) {
  const { createTaskAction } = await import("@/app/actions");
  return createTaskAction(prev as never, fd);
}

const TITLE_ERROR = "Title is required (1 to 200 characters)";

beforeEach(() => {
  createTask.mockReset();
  revalidatePath.mockReset();
});

describe("createTaskAction", () => {
  it("AC-001.3 sends the trimmed title and due date, revalidates / and reports success", async () => {
    createTask.mockResolvedValue({ ok: true, task: {} });
    const result = await run(idle, form("  Buy milk  ", "2027-01-15"));
    expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", due_date: "2027-01-15" });
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(result).toEqual({ status: "success", seq: 1 });
  });

  it("AC-001.3 sends an empty or missing due date as null", async () => {
    createTask.mockResolvedValue({ ok: true, task: {} });
    await run(idle, form("Buy milk", ""));
    expect(createTask).toHaveBeenLastCalledWith({ title: "Buy milk", due_date: null });
    await run(idle, form("Buy milk"));
    expect(createTask).toHaveBeenLastCalledWith({ title: "Buy milk", due_date: null });
  });

  it("AC-001.3 increases seq on every success", async () => {
    createTask.mockResolvedValue({ ok: true, task: {} });
    expect(await run({ status: "success", seq: 4 }, form("Buy milk"))).toEqual({ status: "success", seq: 5 });
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   \t "],
    ["over 200 characters", "x".repeat(201)],
  ])("AC-001.4 rejects a title that is %s and sends no request", async (_name, title) => {
    const result = await run(idle, form(title, "2027-01-15"));
    expect(result).toEqual({ status: "invalid", errors: { title: TITLE_ERROR } });
    expect(createTask).not.toHaveBeenCalled();
  });

  it("AC-001.4 rejects a missing title field", async () => {
    const result = await run(idle, form(null));
    expect(result).toEqual({ status: "invalid", errors: { title: TITLE_ERROR } });
    expect(createTask).not.toHaveBeenCalled();
  });

  it("AC-001.4 accepts 200 characters after trimming", async () => {
    createTask.mockResolvedValue({ ok: true, task: {} });
    const title = "x".repeat(200);
    await run(idle, form(` ${title} `));
    expect(createTask).toHaveBeenCalledWith({ title, due_date: null });
  });

  it("AC-001.5 maps API title and due_date errors to their messages", async () => {
    createTask.mockResolvedValueOnce({ ok: false, kind: "invalid", fields: { title: true } });
    expect(await run(idle, form("x"))).toEqual({ status: "invalid", errors: { title: TITLE_ERROR } });
    createTask.mockResolvedValueOnce({ ok: false, kind: "invalid", fields: { due_date: true } });
    expect(await run(idle, form("x", "2027-02-30"))).toEqual({
      status: "invalid",
      errors: { due_date: "Due date must be a valid date" },
    });
  });

  it("AC-001.7 maps an unavailable API to the save error and does not revalidate", async () => {
    createTask.mockResolvedValue({ ok: false, kind: "unavailable" });
    const result = await run(idle, form("Buy milk"));
    expect(result).toEqual({ status: "failed", message: "The task could not be saved. Try again later." });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("validateTitle", () => {
  it("AC-001.4 trims and checks 1 to 200 characters", async () => {
    const { validateTitle } = await import("@/lib/tasks/form");
    expect(validateTitle("  Buy milk ")).toEqual({ ok: true, title: "Buy milk" });
    expect(validateTitle("")).toEqual({ ok: false, message: TITLE_ERROR });
    expect(validateTitle("   ")).toEqual({ ok: false, message: TITLE_ERROR });
    expect(validateTitle("x".repeat(201))).toEqual({ ok: false, message: TITLE_ERROR });
    expect(validateTitle(null)).toEqual({ ok: false, message: TITLE_ERROR });
    expect(validateTitle(5)).toEqual({ ok: false, message: TITLE_ERROR });
    expect(validateTitle("x".repeat(200)).ok).toBe(true);
  });
});
