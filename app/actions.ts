"use server";

import { revalidatePath } from "next/cache";

import { createTask } from "@/lib/tasks/api";
import {
  DUE_DATE_ERROR,
  SAVE_ERROR,
  TITLE_ERROR,
  validateTitle,
} from "@/lib/tasks/form";
import type { TaskFormState } from "@/lib/tasks/form";

export async function createTaskAction(
  prev: TaskFormState,
  formData: FormData,
): Promise<TaskFormState> {
  const checked = validateTitle(formData.get("title"));
  if (!checked.ok) {
    return { status: "invalid", errors: { title: TITLE_ERROR } };
  }

  const rawDue = formData.get("due_date");
  const due_date = typeof rawDue === "string" && rawDue !== "" ? rawDue : null;

  const result = await createTask({ title: checked.title, due_date });
  if (result.ok) {
    revalidatePath("/");
    return {
      status: "success",
      seq: (prev.status === "success" ? prev.seq : 0) + 1,
    };
  }
  if (result.kind === "invalid") {
    const errors: { title?: string; due_date?: string } = {};
    if (result.fields.title) errors.title = TITLE_ERROR;
    if (result.fields.due_date) errors.due_date = DUE_DATE_ERROR;
    return { status: "invalid", errors };
  }
  return { status: "failed", message: SAVE_ERROR };
}
