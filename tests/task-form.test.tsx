import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const TITLE_ERROR = "Title is required (1 to 200 characters)";
const DUE_ERROR = "Due date must be a valid date";
const SAVE_ERROR = "The task could not be saved. Try again later.";

async function setup(reply: unknown) {
  const { TaskForm } = await import("@/app/_components/task-form");
  const action = vi.fn().mockResolvedValue(reply);
  render(<TaskForm action={action} />);
  const title = screen.getByLabelText("Title") as HTMLInputElement;
  const due = screen.getByLabelText("Due date (optional)") as HTMLInputElement;
  return { action, title, due };
}

function fill(el: HTMLInputElement, value: string) {
  fireEvent.change(el, { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

describe("TaskForm", () => {
  it("AC-001.2 offers a title field, a date input and a submit button", async () => {
    const { title, due } = await setup({ status: "idle" });
    expect(title).toHaveAttribute("type", "text");
    expect(due).toHaveAttribute("type", "date");
    expect(screen.getByRole("button", { name: "Add task" })).toHaveAttribute("type", "submit");
  });

  it("AC-001.3 submits the entered values and clears both fields on success", async () => {
    const { action, title, due } = await setup({ status: "success", seq: 1 });
    fill(title, "Buy milk");
    fill(due, "2027-01-15");
    submit();
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const fd = action.mock.calls[0][1] as FormData;
    expect(fd.get("title")).toBe("Buy milk");
    expect(fd.get("due_date")).toBe("2027-01-15");
    await waitFor(() => expect(title.value).toBe(""));
    expect(due.value).toBe("");
    expect(await screen.findByRole("status")).toHaveTextContent("Task added");
  });

  it("AC-001.4 shows the title message next to the title field and keeps the values", async () => {
    const { title, due } = await setup({ status: "invalid", errors: { title: TITLE_ERROR } });
    fill(title, "   ");
    fill(due, "2027-01-15");
    submit();
    const message = await screen.findByText(TITLE_ERROR);
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(title.getAttribute("aria-describedby")).toBe(message.id);
    expect(title.value).toBe("   ");
    expect(due.value).toBe("2027-01-15");
  });

  it("AC-001.5 shows the due date message next to the due date field and keeps the values", async () => {
    const { title, due } = await setup({ status: "invalid", errors: { due_date: DUE_ERROR } });
    fill(title, "Buy milk");
    fill(due, "2027-01-15");
    submit();
    const message = await screen.findByText(DUE_ERROR);
    expect(due).toHaveAttribute("aria-invalid", "true");
    expect(due.getAttribute("aria-describedby")).toBe(message.id);
    expect(title).not.toHaveAttribute("aria-invalid", "true");
    expect(title.value).toBe("Buy milk");
    expect(due.value).toBe("2027-01-15");
  });

  it("AC-001.5 shows the title message when the API names the title", async () => {
    const { title } = await setup({ status: "invalid", errors: { title: TITLE_ERROR } });
    fill(title, "Buy milk");
    submit();
    expect(await screen.findByText(TITLE_ERROR)).toBeInTheDocument();
    expect(title.value).toBe("Buy milk");
  });

  it("AC-001.7 shows the save error as an alert and keeps the values", async () => {
    const { title, due } = await setup({ status: "failed", message: SAVE_ERROR });
    fill(title, "Buy milk");
    fill(due, "2027-01-15");
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_ERROR);
    expect(screen.getByText(SAVE_ERROR)).toBeInTheDocument();
    expect(title.value).toBe("Buy milk");
    expect(due.value).toBe("2027-01-15");
  });

  it("AC-001.4 does no validation of its own: an empty title still reaches the action", async () => {
    const { action } = await setup({ status: "invalid", errors: { title: TITLE_ERROR } });
    submit();
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect((action.mock.calls[0][1] as FormData).get("title")).toBe("");
  });
});
