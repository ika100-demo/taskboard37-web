# Verification — 001 Task list and create form on the start page

**Result:** pass
**Commit:** 01d4970 · **Base:** e7c0fe5 · **Trace:** 7/7 criteria named by tests

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/task-list.test.tsx::AC-001.1 lists tasks in the given order with title and YYYY-MM-DD or No due date`; `tests/page.test.tsx::AC-001.1 lists the tasks in API order and the welcome content is gone`; `tests/tasks-api.test.ts::AC-001.1 returns the tasks in the order the API sent them, from GET API_URL/tasks`; `tests/page.test.tsx::AC-001.1 is rendered fresh on every request` | `lib/tasks/api.ts:59`, `app/_components/task-list.tsx:18`, `app/page.tsx:8` | The tests assert the order, the title, `YYYY-MM-DD`, `No due date`, and that the hero, "Get started" and "What's included" content is gone. The due date is never parsed (`task-list.tsx:27`). |
| AC-001.2 | met | `tests/page.test.tsx::AC-001.2 shows No tasks yet together with the create form`; `tests/task-list.test.tsx::AC-001.2 shows No tasks yet and no list for an empty result`; `tests/task-form.test.tsx::AC-001.2 offers a title field, a date input and a submit button`; `tests/tasks-api.test.ts::AC-001.2 returns an empty list for []` | `app/_components/task-list.tsx:15`, `app/_components/task-form.tsx:54`, `app/page.tsx:23` | |
| AC-001.3 | met | `tests/page.test.tsx::AC-001.3 shows the created task as the last list entry without a reload and clears the form`; `tests/tasks-api.test.ts::AC-001.3 posts exactly title and due_date as JSON and returns the created task`, `::AC-001.3 sends an empty due date as null`; `tests/tasks-action.test.ts::AC-001.3 sends the trimmed title and due date, revalidates / and reports success`, `::AC-001.3 sends an empty or missing due date as null`; `tests/task-form.test.tsx::AC-001.3 submits the entered values and clears both fields on success` | `lib/tasks/api.ts:75`, `lib/tasks/api.ts:80`, `app/actions.ts:24`, `app/actions.ts:28`, `app/_components/task-form.tsx:29`, `app/page.tsx:29` | The test was tightened in 01d4970. The page-level test drives the real `HomePage`, `TaskForm` and `createTaskAction` against a stateful fake API. The re-render runs only when the action calls `revalidatePath`, which stands in for Next's server refresh, so no manual reload is involved. The test asserts three list items within `timeout: 2000`, with `Buy milk` / `2027-01-15` last and the earlier items in order. It also asserts that both fields are empty and that `createTask` was called with `{title:"Buy milk", due_date:"2027-01-15"}`. The API-level tests assert the `POST ${API_URL}/tasks` JSON body and `null` for an empty date. |
| AC-001.4 | met | `tests/tasks-action.test.ts::AC-001.4 rejects a title that is %s and sends no request` (empty, whitespace only, 201 chars), `::AC-001.4 rejects a missing title field`, `::AC-001.4 accepts 200 characters after trimming`; `tests/tasks-action.test.ts::validateTitle AC-001.4 trims and checks 1 to 200 characters`; `tests/task-form.test.tsx::AC-001.4 shows the title message next to the title field and keeps the values` | `lib/tasks/form.ts:12`, `app/actions.ts:18`, `app/_components/task-form.tsx:63` | No request is sent: `createTask`, the only POST path, is not called. For "next to the title field", the test asserts that `aria-describedby` points to the message. |
| AC-001.5 | met | `tests/tasks-api.test.ts::AC-001.5 maps a 422 with loc ending in title to invalid title`, `::…ending in due_date…`, `::AC-001.5 sets both fields when both are named`, `::AC-001.5 treats a 422 whose detail is not a non-empty array as unavailable`; `tests/tasks-action.test.ts::AC-001.5 maps API title and due_date errors to their messages`; `tests/task-form.test.tsx::AC-001.5 shows the due date message next to the due date field and keeps the values`, `::AC-001.5 shows the title message when the API names the title` | `lib/tasks/api.ts:92`, `app/actions.ts:34`, `app/_components/task-form.tsx:76` | `tests/tasks-api.test.ts::AC-001.5 treats a 201 with a due_date of the wrong type as unavailable` actually tests AC-001.7 behaviour. The label is wrong but harmless. |
| AC-001.6 | met | `tests/tasks-api.test.ts::AC-001.6 maps 503…`, `::…an unlisted status…`, `::…wrongly shaped or non-JSON body…`, `::…a refused connection and a timeout…`, `::…missing API_URL…`, `::…no-store … never retries`, `::AC-001.6 limits the request to 3 seconds`; `tests/task-list.test.tsx::AC-001.6 shows the load error as an alert in place of the list`; `tests/page.test.tsx::AC-001.6 shows the load error in place of the list, with the form` | `lib/tasks/api.ts:31`, `lib/tasks/api.ts:63`, `app/_components/task-list.tsx:7` | For the 3 s limit, the tests assert `AbortSignal.timeout(3000)` and that a `TimeoutError` maps to a failure. |
| AC-001.7 | met | `tests/tasks-api.test.ts::AC-001.7 maps 503, other statuses, bad 201 bodies, refused connections and timeouts to unavailable`, `::AC-001.7 treats a 422 naming neither field as unavailable`, `::AC-001.7 never retries…`, `::AC-001.7 limits the request to 3 seconds`; `tests/tasks-action.test.ts::AC-001.7 maps an unavailable API to the save error and does not revalidate`; `tests/task-form.test.tsx::AC-001.7 shows the save error as an alert and keeps the values` | `lib/tasks/api.ts:82`, `lib/tasks/api.ts:112`, `app/actions.ts:40`, `app/_components/task-form.tsx:83` | For "list unchanged", the test asserts that `revalidatePath` is not called and no task is created. |

## Non-goals

The spec lists no non-goals. The build adds no authentication, no client-side calls to the Task API and no retries. The header, footer and skip link (`app/layout.tsx`) are unchanged. ✔

The new element-wide `form`, `label` and `input` rules in `app/globals.css` affect every form on the site. Today this is the only form, so they are acceptable. The layout chrome is not touched.

## Deviations from the plan

- Some files are in no task's `files`. `tests/task-form.test.tsx`, `tests/task-list.test.tsx`, `tests/tasks-action.test.ts` and `tests/tasks-api.test.ts` are the red-first acceptance tests. `docs/backlog.md` is the generated spec index row. Acceptable.
- `app/page.tsx:23` uses `h2#add-task-title`, while design.md says `add-title`. The id is internal and `aria-labelledby` matches it. Acceptable.
- In `app/_components/task-form.tsx:12`, the error id sits on the message's inner `<span>`, not on a `<p id="task-title-error">` slot, and the slot renders only when there is an error. The save alert is a `<div role="alert">` wrapping a `<p>`. The accessible behaviour is the same. Acceptable.
- All tasks t1 to t6 have `done: true`. Every `ux.md` screen and state is present: list, empty, load error, initial form, pending `Adding…`, title and due-date errors, save error, and success with the `Task added` status. ✔

## Contract

The build matches `design.md` and the spec's system contract:

- `GET` and `POST ${API_URL}/tasks`, with `no-store`, a 3 s timeout and no retry.
- A 422 maps by the last element of `loc`. A 422 naming neither field, or any unlisted status, gives the load or save error.
- `API_URL` is read on every call (`lib/tasks/api.ts:32`).

There is no `contract/` copy, so `tests/contract/adapter.ts` stays unwired, as design.md decides. ✔

## Tightened acceptance tests

| File | Reason | Asserts the criterion as written |
|---|---|---|
| `tests/page.test.tsx` (commit 01d4970, approved by the user) | The previous verification (23b8470) found AC-001.3 TEST LOOSER: the visible outcome "created task appears as the last list entry" was not asserted. | Yes. The test asserts that the created task (`Buy milk`, `2027-01-15`) is the last of three list items within 2000 ms with no manual reload, that the earlier items keep their order, and that both fields are empty. The `revalidatePath` mock re-renders the page, which stands in for Next's server refresh. The refresh happens only when the action calls it. The request body sent to `API_URL` is asserted in `tests/tasks-api.test.ts`. |

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
