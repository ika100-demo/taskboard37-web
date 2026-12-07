import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listTasks = vi.fn();

vi.mock("@/lib/tasks/api", () => ({ listTasks, createTask: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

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

beforeEach(() => listTasks.mockReset());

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
