import { useState } from 'react'
import { useNavigate } from 'react-router'
import TaskForm from '../features/tasks/TaskForm.jsx'
import { createTask } from '../features/tasks/tasksApi.js'
import './TaskListPage.css'

export default function NewTaskPage() {
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(values) {
    setSubmitting(true)
    try {
      const task = await createTask(values)
      navigate(`/tasks/${task.id}`)
    } finally {
      setSubmitting(false)
    }
  }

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
      <TaskForm
        submitLabel="Create task"
        submitting={submitting}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/tasks')}
      />
    </section>
  )
}
