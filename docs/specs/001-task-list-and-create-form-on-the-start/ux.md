---
spec_id: 001-task-list-and-create-form-on-the-start
spec_hash: 902027b469e8
---

# UX — 001 Task list and create form on the start page

The spec has no stories, so the flows below follow what a person does on the start page: view tasks, add a task, correct an invalid entry, meet an outage. There is one screen: the start page `/`. It replaces the template's welcome content. The site header, footer and skip link from `app/layout.tsx` stay as they are.

## Flows

### Flow 1: View tasks

1. The person opens `/`. The website's server calls `GET ${API_URL}/tasks` (3 s timeout) before it renders the page. (AC-001.1)
2. When the API returns tasks, the "Tasks" section shows them as an ordered list in the order the API returned them (oldest first). Each entry shows its title and its due date as `YYYY-MM-DD`, or `No due date`. (AC-001.1)
3. When the API returns `[]`, the section shows `No tasks yet` instead of a list. The create form is shown below it. (AC-001.2)
4. When the API cannot be reached, answers `503` or an unlisted status, or times out, the section shows `Tasks could not be loaded. Try again later.` instead of the list. The create form is still shown. (AC-001.6)

### Flow 2: Add a task

1. In the "Add a task" form the person types a title (`Buy milk`). They can pick a due date in the date input (`2027-01-15`) or leave it empty. (AC-001.2, AC-001.3)
2. They press "Add task", either by clicking it or by pressing Enter in a field. While the request runs, the button is disabled and reads `Adding…`. (AC-001.3)
3. The server action trims the title and checks it. If it is valid, the server sends `POST ${API_URL}/tasks` with `{"title": "Buy milk", "due_date": "2027-01-15"}`, or `"due_date": null` when the date is empty. (AC-001.3)
4. When the API answers `201`, the new task appears as the last entry of the list within 2 seconds, with no manual reload. If the list showed `No tasks yet` before, a one-entry list replaces that text. Both fields are cleared, focus returns to the Title field, and a hidden status message `Task added` is announced. (AC-001.3)

### Flow 3: Correct an invalid entry

1. The person submits with an empty title, a title of only spaces, or a title longer than 200 characters after trimming. (AC-001.4)
2. `Title is required (1 to 200 characters)` appears directly below the Title field. The entered values stay in both fields. No `POST /tasks` is sent, the list does not change, and focus moves to the Title field. (AC-001.4)
3. If the API answers `422` anyway:
   - For a `detail` item whose `loc` ends in `title`, the same title message appears below the Title field.
   - For a `loc` ending in `due_date`, `Due date must be a valid date` appears below the Due date field.
   - The values stay in both fields, and focus moves to the first field that has a message.
   - A `422` that names neither field is handled as in Flow 4. (AC-001.5)
4. The person corrects the entry and submits again (Flow 2). The field message goes away when the submit succeeds or when a new submit gives a different result. (AC-001.4, AC-001.5)

### Flow 4: Save fails

1. The person submits a valid form while the API cannot be reached, answers `503` or an unlisted status, or does not answer within 3 s. (AC-001.7)
2. `The task could not be saved. Try again later.` appears above the "Add task" button. The entered values stay in both fields, and the list does not change. The website never retries on its own. (AC-001.7)
3. The person can press "Add task" again later. A successful submit removes the message. (AC-001.7)

## Screens

### Start page: route `/`

Purpose: read all tasks and add a new one. Server-rendered page (`app/page.tsx`). Only the form is a client component, so it can show pending, error and reset states.

Elements, top to bottom, inside `<main id="main-content">`:

1. `h1` "Tasks" (page title; the document title stays `taskboard37-web`).
2. Section "Your tasks", with the `h2` "Your tasks". It contains one of:
   - an ordered list (`<ol>`) of tasks. Each `<li>` shows:
     - the title, as plain text with long titles wrapping (never truncated)
     - on a second line in muted text, the due date as `YYYY-MM-DD` in a `<time dateTime="YYYY-MM-DD">`, or the text `No due date` (AC-001.1)
   - or the empty text `No tasks yet` (AC-001.2)
   - or the load error `Tasks could not be loaded. Try again later.` (AC-001.6)
3. Section "Add a task", with the `h2` "Add a task", containing the form (AC-001.2, AC-001.3):
   - Label "Title" + text input (`name="title"`). Below it, the title error slot. The input has no `required` and no `maxLength` attribute, so that the spec's own message is the one shown, and a title longer than 200 characters can be typed and rejected. (AC-001.4)
   - Label "Due date (optional)" + `<input type="date" name="due_date">`. Below it, the due date error slot. (AC-001.2, AC-001.5)
   - Form-level message slot for the save error. (AC-001.7)
   - Primary button "Add task" (`type="submit"`).
   - The form has `noValidate`, so the browser never shows its own bubbles in place of the spec's messages.

The list comes before the form, so a newly added task appears as the last entry, right above the form the person just used.

```
+------------------------------------------------------+
| [T] taskboard37-web            Health  Ready  Metrics |  (existing header)
+------------------------------------------------------+
|  Tasks                                          (h1)  |
|                                                       |
|  Your tasks                                     (h2)  |
|  +-------------------------------------------------+  |
|  | Write report                                    |  |
|  | 2027-01-10                                      |  |
|  +-------------------------------------------------+  |
|  | Call plumber                                    |  |
|  | No due date                                     |  |
|  +-------------------------------------------------+  |
|                                                       |
|  Add a task                                     (h2)  |
|  Title                                                |
|  [______________________________________________]     |
|  (title error)                                        |
|  Due date (optional)                                  |
|  [ yyyy-mm-dd  [cal] ]                                |
|  (due date error)                                     |
|  (save error)                                         |
|  [ Add task ]                                         |
+------------------------------------------------------+
|                                    (existing footer)  |
+------------------------------------------------------+
```

Reuses:
- the `SiteHeader`, `SiteFooter` and skip link from `app/layout.tsx`, unchanged
- the `.section`, `.section-head` and `.section-title` classes for the two sections
- `.btn .btn-primary` for "Add task"
- the `.card` surface look for the list entries (the template's `ul.grid` of `FeatureCard`s is not reused)
- tokens from `app/globals.css`

New styles that are needed: form field, field error, muted date line. The template's hero, feature grid and "Get started" content are removed. (AC-001.1)

Criteria: AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7.

## States

### Start page `/`: list area ("Your tasks")

| State | What the person sees |
|---|---|
| Loading | The page is rendered on the server, so the person sees no loading view inside the page. The browser's normal page load applies, at most about 3 s (the API timeout). |
| Empty | `No tasks yet` in place of the list, with the create form below. (AC-001.2) |
| Error | `Tasks could not be loaded. Try again later.` in place of the list (`role="alert"`, with a text-only warning prefix, see Accessibility), with the create form below. (AC-001.6) |
| Success | The ordered list of tasks. Each entry shows its title and `YYYY-MM-DD` or `No due date`. (AC-001.1) |

### Start page `/`: create form ("Add a task")

| State | What the person sees |
|---|---|
| Empty (initial) | Empty Title field, empty Due date field, enabled "Add task" button, no messages. (AC-001.2) |
| Loading (submitting) | Button disabled, label `Adding…`. The fields keep their values. (AC-001.3) |
| Error: invalid title (client or `422` title) | `Title is required (1 to 200 characters)` below the Title field. Values kept. (AC-001.4, AC-001.5) |
| Error: invalid due date (`422` due_date) | `Due date must be a valid date` below the Due date field. Values kept. (AC-001.5) |
| Error: save failed (unreachable, `503`, unlisted status, unnamed `422`, timeout) | `The task could not be saved. Try again later.` above the button. Values kept, list unchanged. (AC-001.7) |
| Success | The new task is the last list entry (it replaces `No tasks yet` when the list was empty). Both fields are empty, there are no messages, and the hidden status `Task added` is announced. (AC-001.3) |

When the list could not be loaded and a later submit succeeds, the page re-renders from the server. The list area then shows whatever the next `GET /tasks` returns.

## Accessibility

- **Headings:** one `h1` "Tasks". `h2` "Your tasks" and `h2` "Add a task", each section labelled by its heading (`aria-labelledby`).
- **Keyboard order:**
  - skip link, brand link, header nav (Health, Ready, Metrics)
  - Title input, Due date input, "Add task" button
  - footer links
- List entries contain no interactive elements and take no tab stop. "Skip to content" lands on `main`.
- **Labels:**
  - Each input has a visible `<label for>`: "Title" and "Due date (optional)".
  - Each error slot has an id. When it shows a message, its input gets `aria-invalid="true"` and `aria-describedby` pointing to it.
  - The button's accessible name is "Add task" (`Adding…` while pending, with `aria-disabled`/`disabled`).
- **Focus after each action:**
  - After success, focus goes to the Title field (ready for the next task).
  - After a title or due date error, focus goes to the first field that has a message.
  - After a save error, focus stays on the "Add task" button. The message is announced through `role="alert"`.
  - After a page load, normal document focus applies.
- **Announcements:**
  - Field errors and the save error are announced: the save error with `role="alert"`, field errors through focus plus `aria-describedby`.
  - The load error has `role="alert"`.
  - A visually hidden `role="status"` (polite) region announces `Task added` after a successful create.
- **Colour-independent messages:**
  - Every error is a full sentence of text, starting with a text or icon prefix ("Error:" as visually hidden text before the sentence, plus a decorative icon with `aria-hidden`), so red is never the only signal.
  - Invalid inputs also get a thicker border, not just a colour change.
  - The date line uses muted text that still meets the 4.5:1 contrast ratio in both themes.
- **List semantics:** `<ol>` because order (creation order) carries meaning. The due date is a `<time>` element. `No due date` is plain text.
