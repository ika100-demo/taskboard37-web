import { createTaskAction } from "./actions";
import { TaskForm } from "./_components/task-form";
import { TaskList } from "./_components/task-list";
import { listTasks } from "@/lib/tasks/api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const result = await listTasks();
  return (
    <main id="main-content">
      <h1 className="section-title">Tasks</h1>

      <section className="section" aria-labelledby="tasks-title">
        <div className="section-head">
          <h2 id="tasks-title" className="section-title">
            Your tasks
          </h2>
        </div>
        <TaskList result={result} />
      </section>

      <section className="section" aria-labelledby="add-task-title">
        <div className="section-head">
          <h2 id="add-task-title" className="section-title">
            Add a task
          </h2>
        </div>
        <TaskForm action={createTaskAction} />
      </section>
    </main>
  );
}
