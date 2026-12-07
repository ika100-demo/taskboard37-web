"use client";

import { useActionState, useEffect, useRef, useState, startTransition } from "react";
import type { FormEvent } from "react";
import { ADDED_STATUS, initialTaskFormState } from "@/lib/tasks/form";
import type { TaskFormState } from "@/lib/tasks/form";

export type TaskFormProps = {
  action: (prev: TaskFormState, formData: FormData) => Promise<TaskFormState>;
};

function Message({ id, text, className }: { id?: string; text: string; className: string }) {
  return (
    <p className={className}>
      <span className="visually-hidden">Error: </span>
      <span aria-hidden="true">!</span> <span id={id}>{text}</span>
    </p>
  );
}

export function TaskForm({ action }: TaskFormProps) {
  const [state, dispatch, isPending] = useActionState(action, initialTaskFormState);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const dueRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (state.status === "success") {
      // Reset the controlled values once the server confirmed the new task.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTitle("");
      setDueDate("");
      titleRef.current?.focus();
    } else if (state.status === "invalid") {
      if (state.errors.title) titleRef.current?.focus();
      else if (state.errors.due_date) dueRef.current?.focus();
    } else if (state.status === "failed") {
      buttonRef.current?.focus();
    }
  }, [state]);

  const titleError = state.status === "invalid" ? state.errors.title : undefined;
  const dueError = state.status === "invalid" ? state.errors.due_date : undefined;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return (
    <form noValidate aria-label="Add a task" onSubmit={onSubmit}>
      <label htmlFor="task-title">Title</label>
      <input
        ref={titleRef}
        id="task-title"
        name="title"
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-invalid={titleError ? "true" : undefined}
        aria-describedby={titleError ? "task-title-error" : undefined}
      />
      {titleError ? <Message id="task-title-error" text={titleError} className="field-error" /> : null}

      <label htmlFor="task-due-date">Due date (optional)</label>
      <input
        ref={dueRef}
        id="task-due-date"
        name="due_date"
        type="date"
        value={dueDate}
        onChange={(e) => setDueDate(e.target.value)}
        aria-invalid={dueError ? "true" : undefined}
        aria-describedby={dueError ? "task-due-date-error" : undefined}
      />
      {dueError ? (
        <Message id="task-due-date-error" text={dueError} className="field-error" />
      ) : null}

      {state.status === "failed" ? (
        <div role="alert">
          <Message text={state.message} className="message-error" />
        </div>
      ) : null}

      <button ref={buttonRef} type="submit" className="btn btn-primary" disabled={isPending}>
        {isPending ? "Adding…" : "Add task"}
      </button>

      <p role="status" className="visually-hidden">
        {state.status === "success" ? ADDED_STATUS : ""}
      </p>
    </form>
  );
}
