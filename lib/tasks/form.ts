export const TITLE_ERROR = "Title is required (1 to 200 characters)";
export const DUE_DATE_ERROR = "Due date must be a valid date";
export const SAVE_ERROR = "The task could not be saved. Try again later.";
export const LOAD_ERROR = "Tasks could not be loaded. Try again later.";
export const EMPTY_TEXT = "No tasks yet";
export const NO_DUE_DATE = "No due date";
export const ADDED_STATUS = "Task added";

const MAX_TITLE_LENGTH = 200;

/** Trims leading and trailing whitespace; valid when 1..200 characters remain. */
export function validateTitle(
  raw: unknown,
): { ok: true; title: string } | { ok: false; message: typeof TITLE_ERROR } {
  if (typeof raw !== "string") return { ok: false, message: TITLE_ERROR };
  const title = raw.trim();
  if (title.length < 1 || title.length > MAX_TITLE_LENGTH) {
    return { ok: false, message: TITLE_ERROR };
  }
  return { ok: true, title };
}

export type TaskFormState =
  | { status: "idle" }
  | { status: "success"; seq: number }
  | { status: "invalid"; errors: { title?: string; due_date?: string } }
  | { status: "failed"; message: typeof SAVE_ERROR };

export const initialTaskFormState: TaskFormState = { status: "idle" };
