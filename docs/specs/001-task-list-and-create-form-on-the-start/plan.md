---
spec_id: 001-task-list-and-create-form-on-the-start
shape: web-nextjs
spec_hash: 902027b469e8
summary: Server-rendered task list and a create form on the start page, backed by the Task API at API_URL
tasks:
  - id: t1
    title: Add the server-side Task API client
    files: [lib/tasks/api.ts, docs/env-vars.md]
    covers: [AC-001.1, AC-001.3, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: Add form messages, title validation and form state type
    files: [lib/tasks/form.ts]
    covers: [AC-001.4]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t3
    title: Add the createTaskAction server action
    files: [app/actions.ts]
    covers: [AC-001.3, AC-001.4, AC-001.5, AC-001.7]
    parallel_safe: true
    depends_on: [t1, t2]
    done: true
  - id: t4
    title: Add the TaskForm client component
    files: [app/_components/task-form.tsx]
    covers: [AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.7]
    parallel_safe: true
    depends_on: [t2]
    done: true
  - id: t5
    title: Add the TaskList server component
    files: [app/_components/task-list.tsx]
    covers: [AC-001.1, AC-001.2, AC-001.6]
    parallel_safe: true
    depends_on: [t1, t2]
    done: true
  - id: t6
    title: Replace the welcome page with the task page
    files: [app/page.tsx, app/globals.css, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: [t3, t4, t5]
    done: true
---

# Plan — 001 Task list and create form on the start page

The contract each task implements is in [design.md](design.md). Levels: t1, t2 → t3, t4, t5 → t6.

## t1 — Add the server-side Task API client

**Files:** lib/tasks/api.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.3, AC-001.5, AC-001.6, AC-001.7
**Goal:** Build the one module that talks to the Task API. It provides `listTasks()` and `createTask()`, which return the discriminated unions in design.md and never throw.

**Implementation notes:**
- Read `process.env.API_URL` inside each call and strip a trailing `/`. When it is unset, log `logger.error("API_URL is not set", { op })` and return the failure result.
- Every call uses `fetch(url, { cache: "no-store", signal: AbortSignal.timeout(3000) })`, with no retry.
- `listTasks`: a `200` must be an array of task-shaped objects (string `id`, `title`, `created_at`; `due_date` a string or null). Anything else, including a JSON parse error, returns `{ ok: false }`. The API's order is kept.
- `createTask`: send the body `JSON.stringify({ title, due_date })` with `content-type: application/json`.
  - `201` with a task-shaped body → ok.
  - `422` whose `detail` is a non-empty array → `invalid`, with fields taken from the last element of each item's `loc` (`title`, `due_date`). A `422` that names neither field → `unavailable`.
  - Everything else → `unavailable`.
- Log one `logger.warn("task api request failed", { op, reason, status? })` per failure, with `reason` one of `status | body | timeout | unreachable`. Never log titles.
- Document `API_URL` in `docs/env-vars.md` under Core, as in design.md.

**Done when:** the unit-level acceptance tests for `@/lib/tasks/api` pass (request shape and URL for AC-001.3; status, body, timeout and refused-connection mapping for AC-001.5, AC-001.6, AC-001.7; order kept for AC-001.1), and `devbox run typecheck` is clean.

## t2 — Add form messages, title validation and form state type

**Files:** lib/tasks/form.ts
**Covers:** AC-001.4
**Goal:** Provide the exact user-facing strings, the pure `validateTitle` rule and the `TaskFormState` type, so that the action, the form and the list share one source.

**Implementation notes:**
- Export the constants, `validateTitle`, `TaskFormState` and `initialTaskFormState` exactly as in design.md.
- `validateTitle` accepts `unknown` (it is fed `FormData.get`). Anything that is not a string is invalid. Strings are trimmed with `String.prototype.trim`, and 1 to 200 characters must remain.
- No imports from `next/*`, React or Node, so the module runs on the server and in the browser.

**Done when:** acceptance tests that call `validateTitle` (empty, whitespace only, 200 and 201 characters after trimming) pass.

## t3 — Add the createTaskAction server action

**Files:** app/actions.ts
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.7
**Goal:** Turn a form submit into at most one `POST /tasks` and a `TaskFormState`.

**Implementation notes:**
- The file starts with `"use server"` and exports only `createTaskAction(prev, formData)`.
- An invalid title returns `{ status: "invalid", errors: { title: TITLE_ERROR } }` and never calls `createTask` (AC-001.4).
- An empty or missing `due_date` becomes `null`. Any other value is passed through unchanged.
- On ok, call `revalidatePath("/")` and return `success` with `seq` increased from `prev`.
- Map `invalid` fields to `TITLE_ERROR` / `DUE_DATE_ERROR`, and `unavailable` to `{ status: "failed", message: SAVE_ERROR }`.

**Done when:** the action-level acceptance tests pass, with `@/lib/tasks/api` or `fetch` stubbed and `next/cache` mocked: no request on an invalid title, `{"title":"Buy milk","due_date":"2027-01-15"}` sent, `null` for an empty date, and the state mapped for 422 and 503.

## t4 — Add the TaskForm client component

**Files:** app/_components/task-form.tsx
**Covers:** AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.7
**Goal:** Build the "Add a task" form with controlled fields, a pending state, field and form messages, focus handling and the `Task added` status, driven by an injected `action` prop.

**Implementation notes:**
- `"use client"`. Use `useActionState(action, initialTaskFormState)` and submit via `onSubmit` → `preventDefault` → `startTransition(() => dispatch(new FormData(form)))`. Do not use `<form action>`, because React would reset the fields.
- Markup, ids, labels, `noValidate` and the absence of `required` / `maxLength` follow design.md and ux.md.
- Pending: the button is `disabled` and reads `Adding…`.
- Use a `useEffect` on `state` to handle focus and clearing:
  - success (new `seq`): clear both values and focus Title.
  - invalid: focus the first field that has an error.
  - failed: focus the button.
- Error slots show the message with the visually hidden `Error: ` prefix. The invalid input gets `aria-invalid` + `aria-describedby`. The save error is a `role="alert"` above the button.
- A visually hidden `role="status"` region shows `Task added` after a success. It is empty otherwise.

**Done when:** the component-level acceptance tests that render `<TaskForm action={stub} />` pass: values kept on invalid or failed results, fields cleared on success, the messages at the right fields, the pending label.

## t5 — Add the TaskList server component

**Files:** app/_components/task-list.tsx
**Covers:** AC-001.1, AC-001.2, AC-001.6
**Goal:** Render the "Your tasks" content for each `ListTasksResult`: an ordered list, `No tasks yet`, or the load error.

**Implementation notes:**
- Write it as a Server Component (no `"use client"`). Its props are `{ result: ListTasksResult }`, imported as a type from `@/lib/tasks/api`.
- `<ol className="task-list">` with one `<li className="task">` per task, in the given order. Each holds the title span, plus a due span with `<time dateTime>` or `NO_DUE_DATE`. Never parse the date.
- Empty: `<p>{EMPTY_TEXT}</p>` and no list.
- Error: `<p role="alert">` with the hidden `Error: ` prefix, an `aria-hidden` glyph, and `LOAD_ERROR` in its own span.

**Done when:** the acceptance tests that render `<TaskList result={...} />` pass, for AC-001.1 (order, `YYYY-MM-DD`, `No due date`), AC-001.2 and AC-001.6.

## t6 — Replace the welcome page with the task page

**Files:** app/page.tsx, app/globals.css, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** Wire the list and the form into the start page, remove the template's welcome content, and add the styles ux.md needs.

**Implementation notes:**
- `app/page.tsx`:
  - make it `export const dynamic = "force-dynamic"` and an async `HomePage`.
  - lay it out as `main#main-content` > `h1` "Tasks" > section "Your tasks" (`<TaskList result={await listTasks()} />`) > section "Add a task" (`<TaskForm action={createTaskAction} />`).
  - label each section by its `h2` (`aria-labelledby`), using the `.section`, `.section-head` and `.section-title` classes.
- Delete `app/_components/feature-card.tsx` and `app/_components/icons.tsx`. Nothing else imports them.
- `app/globals.css`:
  - remove the `.hero`, `.eyebrow`, `.dot`, `.hero-title`, `.lead`, `.grid`, `.card-icon`, `.card-title`, `.card-text` and `.steps` rules, and their reduced-motion and animation blocks.
  - add `.task-list` and `.task` (with the `.card` surface look), plus `.task-due` (muted text, at least 4.5:1 contrast in both themes).
  - add the form field and label styles, `.field-error`, `.message-error`, a thicker border on `[aria-invalid="true"]`, and `.visually-hidden`.
  - wrap long titles (`overflow-wrap: anywhere`).
- Rewrite `tests/page.test.tsx` for the new page: main landmark, a single `h1` "Tasks", `h2`s "Your tasks" and "Add a task". Stub `fetch` and mock `next/cache`, and render with `render(await HomePage())`.
- Update `e2e/home.spec.ts`: the `h1` is "Tasks" and the "Check health" link is gone (the header's Health link stays). Keep the 404 and phone-width checks.

**Done when:** all acceptance tests for AC-001.1 to AC-001.7 pass, including the page-level and e2e ones, and `devbox run ci` is green (coverage of 80% or more on `app/**`).
