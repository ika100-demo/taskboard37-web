import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

const t = (title: string, due_date: string | null) => ({
  id: crypto.randomUUID(),
  title,
  due_date,
  created_at: "2026-12-07T10:00:00.000000Z",
});

async function renderList(result: unknown) {
  const { TaskList } = await import("@/app/_components/task-list");
  return render(<TaskList result={result as never} />);
}

describe("TaskList", () => {
  it("AC-001.1 lists tasks in the given order with title and YYYY-MM-DD or No due date", async () => {
    await renderList({
      ok: true,
      tasks: [t("Pay rent", "2027-01-02"), t("Call Bob", null), t("Water plants", "2027-03-04")],
    });
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Pay rent");
    expect(items[0]).toHaveTextContent("2027-01-02");
    expect(items[0]).not.toHaveTextContent("No due date");
    expect(items[1]).toHaveTextContent("Call Bob");
    expect(items[1]).toHaveTextContent("No due date");
    expect(items[2]).toHaveTextContent("Water plants");
    expect(items[2]).toHaveTextContent("2027-03-04");
  });

  it("AC-001.2 shows No tasks yet and no list for an empty result", async () => {
    await renderList({ ok: true, tasks: [] });
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("AC-001.6 shows the load error as an alert in place of the list", async () => {
    await renderList({ ok: false });
    expect(screen.getByRole("alert")).toHaveTextContent("Tasks could not be loaded. Try again later.");
    expect(screen.getByText("Tasks could not be loaded. Try again later.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });
});
