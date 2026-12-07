import type { ListTasksResult } from "@/lib/tasks/api";
import { EMPTY_TEXT, LOAD_ERROR, NO_DUE_DATE } from "@/lib/tasks/form";

export type TaskListProps = { result: ListTasksResult };

export function TaskList({ result }: TaskListProps) {
  if (!result.ok) {
    return (
      <p role="alert" className="message-error">
        <span className="visually-hidden">Error: </span>
        <span aria-hidden="true">!</span> <span>{LOAD_ERROR}</span>
      </p>
    );
  }
  if (result.tasks.length === 0) {
    return <p>{EMPTY_TEXT}</p>;
  }
  return (
    <ol className="task-list">
      {result.tasks.map((task) => (
        <li key={task.id} className="task">
          <span className="task-title">{task.title}</span>
          <span className="task-due">
            {task.due_date === null ? (
              NO_DUE_DATE
            ) : (
              <time dateTime={task.due_date}>{task.due_date}</time>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}
