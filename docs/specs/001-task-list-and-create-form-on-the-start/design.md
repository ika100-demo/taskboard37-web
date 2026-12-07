# Design — 001 Task list and create form on the start page

## Decisions

- The browser never calls the Task API (spec "Notes for this repo"). The start page is an async Server Component that loads the list on each request; the create form posts to a Server Action. Both go through one server-side module, `lib/tasks/api.ts`, the only code that knows `API_URL`, the timeouts and the status mapping.
- `API_URL` is read from `process.env` on every call, never at module load or build time, so one image runs in every environment and e2e tests can point it at a stub. A missing `API_URL` counts as "unreachable" (load or save error) and is logged at `error`.
- Every outgoing call uses `fetch` with `cache: "no-store"` and `signal: AbortSignal.timeout(3000)`, with no retry (spec Timeouts). The page sets `export const dynamic = "force-dynamic"`.
- API results are discriminated unions, never thrown errors, so that the page and the action map each case to exactly one message (AC-001.5, AC-001.6, AC-001.7).
- The title is validated on the server, in the Server Action, before any `POST /tasks` (AC-001.4). The rule lives in one pure function, `validateTitle` in `lib/tasks/form.ts`. The form does no validation of its own, which keeps a single source for the rule. The extra round trip happens on the same server, so it does not matter.
- The form uses controlled inputs and submits with `onSubmit` + `preventDefault`, then calls the `useActionState` dispatcher inside `startTransition`. It does not pass `action={...}` to `<form>`, because React 19 resets uncontrolled form fields after every action, and AC-001.4, AC-001.5 and AC-001.7 need the values kept. On success the component clears its own state.
- After a `201` the action calls `revalidatePath("/")`. The refreshed list then comes back in the same Server Action response, with no manual reload and no client-side list state (AC-001.3).
- `due_date` is shown exactly as the API returns it (`YYYY-MM-DD`). It is never parsed into a `Date`, so time zones cannot shift it (AC-001.1).
- `/api/ready` does not check the Task API. A down API must show the error messages of AC-001.6 and AC-001.7, and must not take the website out of the Service.
- `tests/contract/adapter.ts` stays unwired. The spec's system plan has no shared rules and the repo has no `contract/` copy, so `tests/contract.test.ts` has nothing to drive.
- No ADR. The pattern "browser to web server to API" is decided by the system plan, not here. Everything else is local to this feature.
- The template's `feature-card.tsx` and `icons.tsx` are deleted together with the welcome content (AC-001.1; the icons' notice asks for that). The coverage `include` covers all of `app/**`, so unused files would only lower it.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/api.ts` | `Task` type, `listTasks()`, `createTask()`: fetch, timeout, status and body mapping, logging | new |
| `lib/tasks/form.ts` | message constants, `validateTitle()`, `TaskFormState` type, `initialTaskFormState` | new |
| `app/actions.ts` | `"use server"` `createTaskAction` | new |
| `app/_components/task-list.tsx` | Server Component: list / empty / load-error rendering | new |
| `app/_components/task-form.tsx` | `"use client"` form: controlled fields, pending, messages, focus, status region | new |
| `app/page.tsx` | async start page: h1, both sections, wires the list result and the action | changed (welcome content removed) |
| `app/globals.css` | form field, field error, invalid border, muted date line, task entries, `.visually-hidden` | changed (hero, grid, steps, card-icon rules removed) |
| `docs/env-vars.md` | documents `API_URL` | changed |

## Contract

### Environment

| Variable | Default | Description |
|---|---|---|
| `API_URL` | _(unset: the list shows the load error and a submit shows the save error)_ | Base URL of the Task API, server side only, read per request. Set by the gitops repo to `http://taskboard37-api`. |

### `lib/tasks/api.ts` (server only)

```ts
export type Task = { id: string; title: string; due_date: string | null; created_at: string };

export type ListTasksResult = { ok: true; tasks: Task[] } | { ok: false };

export type CreateTaskResult =
  | { ok: true; task: Task }
  | { ok: false; kind: "invalid"; fields: { title?: true; due_date?: true } }
  | { ok: false; kind: "unavailable" };

export function listTasks(): Promise<ListTasksResult>;
export function createTask(input: { title: string; due_date: string | null }): Promise<CreateTaskResult>;
```

- `listTasks`: `GET ${API_URL}/tasks`. `200` with a JSON array whose every item has a string `id`, `title`, `created_at` and a `due_date` that is a string or `null` → `{ ok: true, tasks }`, in the API's order. Anything else → `{ ok: false }`: `503`, any other status, a non-JSON or wrongly shaped body, a refused connection, a timeout over 3 s, or `API_URL` unset (AC-001.1, AC-001.6).
- `createTask`: `POST ${API_URL}/tasks` with `content-type: application/json` and exactly `{"title": <title>, "due_date": <string|null>}` (AC-001.3).
  - `201` with a task-shaped body → `{ ok: true, task }`.
  - `422` whose `detail` is a non-empty array → `kind: "invalid"`, with `fields.title` set when an item's `loc` ends in `"title"` and `fields.due_date` set when one ends in `"due_date"` (both may be set). A `422` that names neither field → `kind: "unavailable"` (AC-001.5).
  - Anything else → `kind: "unavailable"`, including a `201` with a wrongly shaped body (AC-001.7).
- Never retries. Each failure logs one `logger.warn("task api request failed", { op: "list" | "create", reason: "status" | "body" | "timeout" | "unreachable", status? })`. A missing `API_URL` logs `logger.error("API_URL is not set", { op })`. Titles are never logged.

### `lib/tasks/form.ts` (shared, no server or browser APIs)

```ts
export const TITLE_ERROR = "Title is required (1 to 200 characters)";
export const DUE_DATE_ERROR = "Due date must be a valid date";
export const SAVE_ERROR = "The task could not be saved. Try again later.";
export const LOAD_ERROR = "Tasks could not be loaded. Try again later.";
export const EMPTY_TEXT = "No tasks yet";
export const NO_DUE_DATE = "No due date";
export const ADDED_STATUS = "Task added";

/** Trims leading and trailing whitespace; valid when 1..200 characters remain. */
export function validateTitle(raw: unknown): { ok: true; title: string } | { ok: false; message: typeof TITLE_ERROR };

export type TaskFormState =
  | { status: "idle" }
  | { status: "success"; seq: number }   // seq increases on every success, so the form reacts to each one
  | { status: "invalid"; errors: { title?: string; due_date?: string } }
  | { status: "failed"; message: typeof SAVE_ERROR };

export const initialTaskFormState: TaskFormState; // { status: "idle" }
```

### `app/actions.ts`

```ts
"use server";
export async function createTaskAction(prev: TaskFormState, formData: FormData): Promise<TaskFormState>;
```

1. `validateTitle(formData.get("title"))`. If it fails, return `{ status: "invalid", errors: { title: TITLE_ERROR } }` and send no request (AC-001.4).
2. `due_date` = `formData.get("due_date")`: an empty string or a missing value → `null`, otherwise the string unchanged (AC-001.3).
3. `createTask({ title: trimmed, due_date })`:
   - `ok` → `revalidatePath("/")`, then return `{ status: "success", seq: (prev is success ? prev.seq : 0) + 1 }`.
   - `invalid` → `{ status: "invalid", errors }` with `TITLE_ERROR` for `fields.title` and `DUE_DATE_ERROR` for `fields.due_date`.
   - `unavailable` → `{ status: "failed", message: SAVE_ERROR }` (AC-001.5, AC-001.7).

### `app/_components/task-list.tsx`

`export function TaskList({ result }: { result: ListTasksResult }): JSX.Element`. Renders the content of the "Your tasks" section, without the heading:

- `ok` with tasks → `<ol className="task-list">`. Each `<li className="task">` holds `<span className="task-title">{title}</span>` and `<span className="task-due">`. The second span contains `<time dateTime={due_date}>{due_date}</time>`, or the text `No due date` (AC-001.1).
- `ok` with `[]` → `<p>No tasks yet</p>` and no `<ol>` (AC-001.2).
- not `ok` → `<p role="alert" className="message-error"><span className="visually-hidden">Error: </span><span aria-hidden="true">!</span> <span>Tasks could not be loaded. Try again later.</span></p>` and no `<ol>` (AC-001.6).

Each message sentence sits in its own element, so `getByText("<exact sentence>")` matches it. `toHaveTextContent` on the `alert` matches it as a substring.

### `app/_components/task-form.tsx`

```ts
"use client";
export function TaskForm({ action }: {
  action: (prev: TaskFormState, formData: FormData) => Promise<TaskFormState>;
}): JSX.Element;
```

The page passes `createTaskAction`. Tests pass a stub.

- `<form noValidate aria-label="Add a task">`. Fields, in order:
  - `<label for="task-title">Title</label>` + `<input id="task-title" name="title" type="text">`, with no `required` and no `maxLength` attributes.
  - Error slot `<p id="task-title-error">`.
  - `<label for="task-due-date">Due date (optional)</label>` + `<input id="task-due-date" name="due_date" type="date">`.
  - Error slot `<p id="task-due-date-error">`.
  - Form message slot.
  - `<button type="submit" className="btn btn-primary">`.
- Controlled values. Submit: `preventDefault`, `new FormData(form)`, `startTransition(() => dispatch(fd))` with `[state, dispatch, isPending] = useActionState(action, initialTaskFormState)`.
- Pending: the button is `disabled` and reads `Adding…`, otherwise `Add task` (AC-001.3).
- `invalid`: each message is shown in its slot. The matching input gets `aria-invalid="true"` and `aria-describedby` pointing to the slot. Values are kept. Focus moves to the first field that has a message (AC-001.4, AC-001.5).
- `failed`: `<p role="alert">` above the button holds `The task could not be saved. Try again later.` (with the same hidden `Error: ` prefix pattern). Values are kept and focus goes back to the button (AC-001.7).
- `success` (each new `seq`): both values are cleared, no messages are shown, focus goes to Title, and the visually hidden `<p role="status">` reads `Task added` (AC-001.3).

### `app/page.tsx`

`export const dynamic = "force-dynamic"; export default async function HomePage(): Promise<JSX.Element>`. Tests render it as `render(await HomePage())`, with `next/cache` mocked. Inside `<main id="main-content">`:

- `h1` "Tasks".
- `<section aria-labelledby="tasks-title">` with `h2#tasks-title` "Your tasks" and `<TaskList result={await listTasks()} />`.
- `<section aria-labelledby="add-title">` with `h2#add-title` "Add a task" and `<TaskForm action={createTaskAction} />`.

The template's hero, feature grid and "Get started" section are removed (AC-001.1).
