import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listTasks = vi.fn();
const createTask = vi.fn();
const revalidatePath = vi.fn();

vi.mock("@/lib/tasks/api", () => ({ listTasks, createTask }));
vi.mock("next/cache", () => ({ revalidatePath }));

const t = (title: string, due_date: string | null) => ({
  id: crypto.randomUUID(),
  title,
  due_date,
  created_at: "2026-12-07T10:00:00.000000Z",
});

async function renderPage() {
  const { default: HomePage } = await import("@/app/page");
  return render(await HomePage());
}

beforeEach(() => {
  listTasks.mockReset();
  createTask.mockReset();
  revalidatePath.mockReset();
});

describe("HomePage", () => {
  it("AC-001.1 lists the tasks in API order and the welcome content is gone", async () => {
    listTasks.mockResolvedValue({
      ok: true,
      tasks: [t("Pay rent", "2027-01-02"), t("Call Bob", null)],
    });
    await renderPage();
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(screen.getByRole("heading", { level: 1, name: "Tasks" })).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Pay rent");
    expect(items[0]).toHaveTextContent("2027-01-02");
    expect(items[1]).toHaveTextContent("Call Bob");
    expect(items[1]).toHaveTextContent("No due date");
    expect(screen.queryByText("taskboard37-web")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Get started" })).not.toBeInTheDocument();
    expect(screen.queryByText("What's included")).not.toBeInTheDocument();
  });

  it("AC-001.2 shows No tasks yet together with the create form", async () => {
    listTasks.mockResolvedValue({ ok: true, tasks: [] });
    await renderPage();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByLabelText("Due date (optional)")).toHaveAttribute("type", "date");
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });

  it("AC-001.3 shows the created task as the last list entry without a reload and clears the form", async () => {
    // Fake API holding state: POST /tasks appends, GET /tasks lists in order.
    const store = [t("Pay rent", "2027-01-02"), t("Call Bob", null)];
    listTasks.mockImplementation(async () => ({ ok: true, tasks: [...store] }));
    createTask.mockImplementation(async (body: { title: string; due_date: string | null }) => {
      const task = t(body.title, body.due_date);
      store.push(task);
      return { ok: true, task };
    });
    const { default: HomePage } = await import("@/app/page");
    const view = render(await HomePage());
    // Next re-renders the page on the server after revalidatePath; same document, no reload.
    revalidatePath.mockImplementation(() => {
      void HomePage().then((tree) => view.rerender(tree));
    });
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    const title = screen.getByLabelText("Title") as HTMLInputElement;
    const due = screen.getByLabelText("Due date (optional)") as HTMLInputElement;
    fireEvent.change(title, { target: { value: "Buy milk" } });
    fireEvent.change(due, { target: { value: "2027-01-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));

    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(3), { timeout: 2000 });
    expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", due_date: "2027-01-15" });
    const items = screen.getAllByRole("listitem");
    expect(items[2]).toHaveTextContent("Buy milk");
    expect(items[2]).toHaveTextContent("2027-01-15");
    expect(items[0]).toHaveTextContent("Pay rent");
    expect(items[1]).toHaveTextContent("Call Bob");
    await waitFor(() => expect(title.value).toBe(""));
    expect(due.value).toBe("");
  });

  it("AC-001.6 shows the load error in place of the list, with the form", async () => {
    listTasks.mockResolvedValue({ ok: false });
    await renderPage();
    expect(screen.getByText("Tasks could not be loaded. Try again later.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });

  it("AC-001.1 is rendered fresh on every request", async () => {
    const mod = await import("@/app/page");
    expect(mod.dynamic).toBe("force-dynamic");
  });
});
