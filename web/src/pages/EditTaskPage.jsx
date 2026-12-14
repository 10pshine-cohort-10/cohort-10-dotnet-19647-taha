import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { parseApiError } from '../api/errors.js'
import Skeleton from '../components/ui/Skeleton.jsx'
import TaskForm from '../features/tasks/TaskForm.jsx'
import { assigneeLabel } from '../features/tasks/taskOptions.js'
import { getTask, toFormValues, updateTask } from '../features/tasks/tasksApi.js'
import './TaskListPage.css'

export default function EditTaskPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [result, setResult] = useState({ id: null, task: null, error: null })
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    getTask(id, { signal: controller.signal })
      .then((task) => setResult({ id, task, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return
        const message =
          error.response?.status === 404
            ? 'This task does not exist, or you do not have access to it.'
            : parseApiError(error, [], 'We could not load this task. Try again.').message
        setResult({ id, task: null, error: message })
      })
    return () => controller.abort()
  }, [id])

  async function handleSubmit(values) {
    setSubmitting(true)
    try {
      await updateTask(id, values)
      navigate(`/tasks/${id}`)
    } finally {
      setSubmitting(false)
    }
  }

  const loading = result.id !== id
  const { task, error } = result

  return (
    <section>
      <header className="task-header">
        <div>
          <p className="eyebrow">Edit task</p>
          <h1>{loading ? <Skeleton width="16rem" height="2.5rem" /> : (task?.title ?? 'Task')}</h1>
          <p className="task-header__meta">Changes are saved when you select Save changes.</p>
        </div>
      </header>

      {loading && (
        <div className="form-skeleton" aria-busy="true">
          <p className="visually-hidden" role="status">
            Loading task
          </p>
          <Skeleton width="8rem" height="1.75rem" />
          <Skeleton height="3rem" />
          <Skeleton height="7.5rem" />
          <Skeleton width="12rem" height="1.75rem" />
          <Skeleton height="3rem" />
        </div>
      )}

      {!loading && error && (
        <div className="list-error" role="alert">
          <p>{error}</p>
          <Link to="/tasks">Back to tasks</Link>
        </div>
      )}

      {!loading && task && (
        <TaskForm
          mode="edit"
          initialValues={toFormValues(task)}
          currentAssignee={
            task.assignedToId
              ? {
                  id: task.assignedToId,
                  name: assigneeLabel(task),
                  // The API returns no name for an assignee whose account was deleted.
                  deleted: !task.assignedToName,
                }
              : null
          }
          submitLabel="Save changes"
          submitting={submitting}
          onSubmit={handleSubmit}
          onCancel={() => navigate(`/tasks/${id}`)}
        />
      )}
    </section>
  )
}
