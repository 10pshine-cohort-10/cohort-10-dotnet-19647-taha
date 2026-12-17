import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { parseApiError } from '../api/errors.js'
import Skeleton from '../components/ui/Skeleton.jsx'
import { keepListState, taskListPath } from '../features/tasks/listLocation.js'
import TaskForm from '../features/tasks/TaskForm.jsx'
import { assigneeLabel } from '../features/tasks/taskOptions.js'
import { getTask, toFormValues, updateTask } from '../features/tasks/tasksApi.js'
import useMountedRef from '../hooks/useMountedRef.js'
import './TaskListPage.css'

export default function EditTaskPage() {
  const { id } = useParams()
  // A new id mounts a fresh editor, so the form can never start from a task loaded for another id.
  return <EditTask key={id} id={id} />
}

function EditTask({ id }) {
  const navigate = useNavigate()
  const location = useLocation()
  const listState = keepListState(location.state)
  const mountedRef = useMountedRef()
  const [result, setResult] = useState({ status: 'loading' })
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    getTask(id, { signal: controller.signal })
      .then((task) => setResult({ status: 'ready', task }))
      .catch((error) => {
        if (controller.signal.aborted) return
        const message =
          error.response?.status === 404
            ? 'This task does not exist, or you do not have access to it.'
            : parseApiError(error, [], 'We could not load this task. Try again.').message
        setResult({ status: 'error', message })
      })
    return () => controller.abort()
  }, [id])

  async function handleSubmit(values) {
    setSubmitting(true)
    try {
      await updateTask(id, values)
      // Someone who left the page while saving stays where they went.
      if (mountedRef.current) navigate(`/tasks/${id}`, { state: listState })
    } finally {
      if (mountedRef.current) setSubmitting(false)
    }
  }

  const loading = result.status === 'loading'
  const task = result.status === 'ready' ? result.task : null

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

      {result.status === 'error' && (
        <div className="list-error" role="alert">
          <p>{result.message}</p>
          <Link to={taskListPath(location.state)}>Back to tasks</Link>
        </div>
      )}

      {task && (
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
          currentCategoryName={task.categoryName}
          submitLabel="Save changes"
          submitting={submitting}
          onSubmit={handleSubmit}
          onCancel={() => navigate(`/tasks/${id}`, { state: listState })}
        />
      )}
    </section>
  )
}
