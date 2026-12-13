import { ArrowLeftIcon, PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { parseApiError } from '../api/errors.js'
import Button from '../components/ui/Button.jsx'
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import useAuth from '../context/useAuth.js'
import StatusBadge from '../features/tasks/StatusBadge.jsx'
import { assigneeLabel, formatDate, priorityLabel } from '../features/tasks/taskOptions.js'
import { deleteTask, getTask } from '../features/tasks/tasksApi.js'
import './TaskListPage.css'
import './TaskDetailPage.css'

const DAY = 24 * 60 * 60 * 1000

// "Due today", "Due in 3 days", "2 days overdue". Completed tasks get no hint.
function dueHint(task) {
  if (!task.dueDate || task.status === 'Completed') return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const due = new Date(`${task.dueDate.slice(0, 10)}T00:00:00`)
  const days = Math.round((due - today) / DAY)
  if (days === 0) return { text: 'Due today', overdue: false }
  if (days > 0) return { text: `Due in ${days} ${days === 1 ? 'day' : 'days'}`, overdue: false }
  const late = -days
  return { text: `${late} ${late === 1 ? 'day' : 'days'} overdue`, overdue: true }
}

export default function TaskDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin, user } = useAuth()
  const [result, setResult] = useState({ id: null, task: null, error: null })
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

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

  const loading = result.id !== id
  const { task, error } = result
  const hint = task ? dueHint(task) : null
  // Mirrors the API: admins delete anything, everyone else only tasks they created.
  const canDelete = Boolean(task) && (isAdmin || task.createdById === user?.id)

  function openConfirm() {
    setDeleteError('')
    setConfirming(true)
  }

  async function handleDelete() {
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteTask(id)
      navigate('/tasks', { replace: true })
    } catch (error) {
      setDeleteError(parseApiError(error, [], 'We could not delete the task. Try again.').message)
      setDeleting(false)
    }
  }

  return (
    <section>
      <Link to="/tasks" className="task-detail__back">
        <ArrowLeftIcon size={14} weight="bold" aria-hidden="true" />
        All tasks
      </Link>

      {loading && (
        <div aria-busy="true">
          <p className="visually-hidden" role="status">
            Loading task
          </p>
          <header className="task-header">
            <div className="task-detail__stack">
              <Skeleton width="6rem" height="0.75rem" />
              <Skeleton width="20rem" height="2.5rem" />
            </div>
          </header>
          <div className="task-detail">
            <div className="task-detail__panel task-detail__stack">
              <Skeleton width="40%" />
              <Skeleton />
              <Skeleton width="80%" />
            </div>
            <div className="task-detail__panel task-detail__stack">
              <Skeleton />
              <Skeleton />
              <Skeleton />
            </div>
          </div>
        </div>
      )}

      {!loading && error && (
        <div className="list-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {!loading && task && (
        <>
          <header className="task-header">
            <div>
              <p className="eyebrow">{task.categoryName ?? 'Task'}</p>
              <h1>{task.title}</h1>
              <p className="task-header__meta">
                Created {formatDate(task.createdAt)}
                {task.updatedAt && `, updated ${formatDate(task.updatedAt)}`}
              </p>
            </div>
            <div className="task-detail__actions">
              <Link to={`/tasks/${task.id}/edit`} className="btn btn--secondary">
                <PencilSimpleIcon size={16} aria-hidden="true" />
                Edit
              </Link>
              {canDelete && (
                <Button variant="danger-outline" onClick={openConfirm}>
                  <TrashIcon size={16} aria-hidden="true" />
                  Delete
                </Button>
              )}
            </div>
          </header>

          <div className="task-detail">
            <div className="task-detail__panel">
              <h2>Description</h2>
              {task.description ? (
                <p className="task-detail__description">{task.description}</p>
              ) : (
                <p className="task-detail__description task-detail__description--empty">
                  No description yet.
                </p>
              )}
            </div>

            <div className="task-detail__panel">
              <h2>Details</h2>
              <dl className="task-facts">
                <div>
                  <dt>Status</dt>
                  <dd>
                    <StatusBadge status={task.status} />
                  </dd>
                </div>
                <div>
                  <dt>Priority</dt>
                  <dd>
                    <span className={`priority priority--${task.priority.toLowerCase()}`}>
                      {priorityLabel(task.priority)}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Assignee</dt>
                  <dd>{assigneeLabel(task)}</dd>
                </div>
                <div>
                  <dt>Due</dt>
                  <dd>
                    {formatDate(task.dueDate) ?? 'No due date'}
                    {hint && (
                      <span className={`task-facts__hint${hint.overdue ? ' is-overdue' : ''}`}>
                        {hint.text}
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Category</dt>
                  <dd>{task.categoryName ?? 'No category'}</dd>
                </div>
              </dl>
            </div>
          </div>

          <ConfirmDialog
            open={confirming}
            title="Delete this task?"
            confirmLabel="Delete task"
            busy={deleting}
            error={deleteError}
            onConfirm={handleDelete}
            onCancel={() => setConfirming(false)}
          >
            <p>
              <strong>{task.title}</strong> will be removed for everyone. This cannot be undone.
            </p>
          </ConfirmDialog>
        </>
      )}
    </section>
  )
}
