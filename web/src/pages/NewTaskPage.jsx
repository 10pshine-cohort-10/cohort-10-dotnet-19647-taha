import { useState } from 'react'
import { useNavigate } from 'react-router'
import TaskForm from '../features/tasks/TaskForm.jsx'
import { createTask } from '../features/tasks/tasksApi.js'
import useMountedRef from '../hooks/useMountedRef.js'
import './TaskListPage.css'

export default function NewTaskPage() {
  const navigate = useNavigate()
  const mountedRef = useMountedRef()
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(values) {
    setSubmitting(true)
    try {
      const task = await createTask(values)
      // Someone who left the page while saving stays where they went.
      if (mountedRef.current) {
        navigate(typeof task?.id === 'string' ? `/tasks/${task.id}` : '/tasks')
      }
    } finally {
      if (mountedRef.current) setSubmitting(false)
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
        mode="create"
        submitLabel="Create task"
        submitting={submitting}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/tasks')}
      />
    </section>
  )
}
