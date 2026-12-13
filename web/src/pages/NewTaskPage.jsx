import { useNavigate } from 'react-router'
import TaskForm from '../features/tasks/TaskForm.jsx'
import './TaskListPage.css'

export default function NewTaskPage() {
  const navigate = useNavigate()

  return (
    <section>
      <header className="task-header">
        <div>
          <p className="eyebrow">New task</p>
          <h1>Create a task</h1>
          <p className="task-header__meta">
            Fill in the details. You can change any of them later.
          </p>
        </div>
      </header>
      {/* Saving is wired up in the next commit. */}
      <TaskForm submitLabel="Create task" onCancel={() => navigate('/tasks')} />
    </section>
  )
}
