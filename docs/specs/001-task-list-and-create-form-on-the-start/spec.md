---
spec_id: 001-task-list-and-create-form-on-the-start
title: Task list and create form on the start page
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard37-gitops:001-persistent-tasks-in-postgres-with-a-web
---

# 001 — Task list and create form on the start page

## Problem

The Task API keeps tasks in the memory of one service instance: every restart or redeploy empties the list, and with more than one replica each replica shows a different list. The website was just created from the template and shows no tasks at all, so the only way to record or read a task is to call the API by hand. People who want to use the taskboard therefore cannot rely on it to remember anything and have no screen to work with. Storing tasks in a Postgres database of the system and giving the website a task list with a create form makes the taskboard usable for the first time.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-with-a-web` in `ika100-demo/taskboard37-gitops` for `taskboard37-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.4** Given tasks A, B and C exist, when a person opens the website's start page, then the page shows a task list with A, B and C in creation order (oldest first), each showing its title and its due date as `YYYY-MM-DD`, or `No due date` when it has none.
- **AC-001.5** Given no task exists, when a person opens the website's start page, then the page shows the text `No tasks yet` instead of a list, together with the create form.
- **AC-001.6** Given the start page is open, when a person enters the title `Buy milk` and the due date `2027-01-15` in the create form and submits it, then within 2 seconds and without a manual page reload the task appears as the last entry of the list, the form fields are empty again, and `GET /tasks` of the Task API returns that task with `title` `"Buy milk"` and `due_date` `"2027-01-15"`.
- **AC-001.7** Given the start page is open, when a person submits the create form with a title that is empty, only whitespace, or longer than 200 characters after trimming, then the message `Title is required (1 to 200 characters)` is shown next to the title field, the entered values stay in the form, and no task is created.
- **AC-001.8** Given the Task API is unreachable or answers `503`, when a person opens the start page, then the page shows `Tasks could not be loaded. Try again later.` in place of the list; and when a person submits the create form in that state, then the message `The task could not be saved. Try again later.` is shown, the entered values stay in the form, and no task is created.

### Contract

Provider: `taskboard37-api`. Consumer: `taskboard37-web`, from its server side only, at the base URL `API_URL` (`http://taskboard37-api` in the cluster). All bodies are `application/json`. No authentication (spec non-goal). The contract of `POST /tasks` and `GET /tasks` is the one of the API's spec 001 (`docs/specs/001-create-and-list-tasks-in-memory/design.md` in taskboard37-api), unchanged; this plan adds only the `503` answer.

### `GET /tasks`

- `200`: a JSON array of task objects, oldest first (creation order), `[]` when none exist. No query parameters.
- `503`: `{"detail": "Task storage unavailable"}` when the database is unreachable.

### `POST /tasks`

Request body:

| Field | Type | Rules |
|---|---|---|
| `title` | string, required | JSON string only; trimmed by the API; 1 to 200 characters after trimming |
| `due_date` | string or null, optional | omitted or `null` = no due date; else exactly `YYYY-MM-DD` and a real calendar date; past dates accepted |
| other fields | — | ignored |

Responses:

- `201`: the created task object.
- `422`: FastAPI's standard body, nothing stored: `{"detail": [{"type": "...", "loc": ["body", "title"], "msg": "...", ...}]}`; `detail` is a non-empty array, an invalid `title` gives an item with `loc` `["body", "title"]`, an invalid `due_date` one with `loc` `["body", "due_date"]`.
- `503`: `{"detail": "Task storage unavailable"}` when the database is unreachable; nothing is stored, also when the database fails part-way through the create.

### Task object

| Field | Type | Meaning |
|---|---|---|
| `id` | string | server-generated UUID v4, lowercase hyphenated; stable across restarts |
| `title` | string | the trimmed title |
| `due_date` | string or null | `YYYY-MM-DD` or `null` |
| `created_at` | string | UTC `YYYY-MM-DDTHH:MM:SS.ffffffZ`; the value returned on create is the value listed later, unchanged |

### Probes (API, for the platform)

- `GET /health`: `200` while the process runs, independent of the database.
- `GET /ready`: `200` when the database answers, `503` when it does not.

### Rules

No shared rules: the API's validation is unchanged and stays defined by its spec 001 contract, and its `422` body is FastAPI's (`loc` is a path array, there is no rule id), which the spec 110 field/rule/message format cannot express; the website, by spec A7, shows its fixed field messages for a `422`, which the generated web contract test (provider message at the field) contradicts.

The rules both sides hold, checked by each repo's own tests: `title` is required, a string, and 1 to 200 characters after trimming leading and trailing whitespace (the website applies the same trim before checking); `due_date` is `null` or a `YYYY-MM-DD` calendar date (the website's date input produces only that form or empty, sent as `null`).

### Errors

```yaml
errors:
  status: 422
  body:
    list: detail
    field: loc
    rule: type
    message: msg
  unlisted:
    message: "The task could not be saved. Try again later."
```

- `422` on `POST /tasks`: the website reads the last element of each item's `loc`; `title` shows `Title is required (1 to 200 characters)` at the title field, `due_date` shows `Due date must be a valid date` at the due date field (spec A7), and the entered values stay. A `422` item naming neither field is treated like an unlisted response.
- `503` (`{"detail": "Task storage unavailable"}`), any status the contract does not list, a body that is not the listed JSON, a refused connection or a timeout: on `GET /tasks` the start page shows `Tasks could not be loaded. Try again later.` in place of the list; on `POST /tasks` the form shows `The task could not be saved. Try again later.` and keeps the entered values. The website never retries a create on its own, so a failed submit creates no task.

### Timeouts

- Website server to `GET /tasks`: 3 seconds; on timeout or a refused connection the load error of AC-001.8 is shown. No retry.
- Website server to `POST /tasks`: 3 seconds; on timeout or a refused connection the save error of AC-001.8 is shown. No retry (a create is not idempotent).
- Task API to Postgres: connect timeout 2 seconds, statement timeout 2 seconds; when exceeded or refused the API answers `503` `{"detail": "Task storage unavailable"}` within 5 seconds of the request and rolls the transaction back. `/ready` checks the database with a 1 second limit and answers `503` when it fails; `/health` never touches the database.
- A slow but answering API (below 3 seconds) is shown normally; AC-001.6's 2 seconds holds in dev with the API and database healthy.

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `API_URL=http://taskboard37-api`

### Notes for this repo

The browser never calls the Task API: page load and submit go through the website's server (server component plus a
server action or route handler) to `${API_URL}/tasks`. API_URL is read at request time, not baked in at build time.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given the Task API's `GET /tasks` at `API_URL` returns tasks A, B and C, when a person opens the start page `/`, then the page shows a task list with A, B and C in the order the API returned them (oldest first), each with its title and its `due_date` as `YYYY-MM-DD`, or `No due date` when `due_date` is `null`, and the template's welcome content is gone (system AC-001.4)
- **AC-001.2** Given the Task API's `GET /tasks` returns `[]`, when a person opens the start page, then the page shows the text `No tasks yet` instead of a list, together with the create form (a title field, a due date chosen with a date input, a submit button) (system AC-001.5)
- **AC-001.3** Given the start page is open, when a person enters the title `Buy milk` and the due date `2027-01-15` and submits the form, then the website's server sends `POST /tasks` to `API_URL` with `{"title": "Buy milk", "due_date": "2027-01-15"}` (an empty due date is sent as `null`), and within 2 seconds and without a manual page reload the created task appears as the last entry of the list and both form fields are empty again (system AC-001.6)
- **AC-001.4** Given the start page is open, when a person submits the form with a title that is empty, only whitespace, or longer than 200 characters after trimming, then `Title is required (1 to 200 characters)` is shown next to the title field, the entered values stay in the form and no `POST /tasks` is sent (system AC-001.7)
- **AC-001.5** Given the Task API answers `POST /tasks` with `422` and a `detail` item whose `loc` ends in `title`, when the person submitted the form, then `Title is required (1 to 200 characters)` is shown next to the title field; for a `loc` ending in `due_date` `Due date must be a valid date` is shown next to the due date field; in both cases the entered values stay in the form (system AC-001.7)
- **AC-001.6** Given the Task API is unreachable, answers `503` or another status the contract does not list, or does not answer within 3 seconds, when a person opens the start page, then the page shows `Tasks could not be loaded. Try again later.` in place of the list (with the create form) (system AC-001.8)
- **AC-001.7** Given the Task API is unreachable, answers `503` or another status the contract does not list, or does not answer within 3 seconds, when a person submits a valid create form, then `The task could not be saved. Try again later.` is shown, the entered values stay in the form and the list is unchanged (system AC-001.8)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-07 created from the system plan, with its criteria (spec 147)
- 2026-12-07 approved
- 2026-12-07 building
- 2026-12-07 done
