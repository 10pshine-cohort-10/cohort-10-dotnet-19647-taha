import { WarningCircleIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { parseApiError } from '../api/errors.js'
import Button from '../components/ui/Button.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import useAuth from '../context/useAuth.js'
import StatusBadge from '../features/tasks/StatusBadge.jsx'
import { getTasks } from '../features/tasks/tasksApi.js'
import {
  assigneeLabel,
  formatDate,
  isOverdue,
  priorityLabel,
} from '../features/tasks/taskOptions.js'
import './TaskListPage.css'

const PAGE_SIZE = 20
const SKELETON_ROWS = 6
const skeletonWidths = ['70%', '5rem', '6rem', '3.5rem', '5.5rem', '4.5rem']

function readQuery(searchParams) {
  const page = Number(searchParams.get('page'))
  return { page: page > 0 ? page : 1, pageSize: PAGE_SIZE }
}

export default function TaskListPage() {
  const { isAdmin } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, data: null, error: null })

  const queryString = searchParams.toString()
  const requestKey = `${queryString}#${attempt}`
  const query = readQuery(searchParams)

  useEffect(() => {
    const controller = new AbortController()

    getTasks(readQuery(new URLSearchParams(queryString)), { signal: controller.signal })
      .then((data) => setResult({ key: requestKey, data, error: null }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, data: null, error: parseApiError(error).message })
        }
      })

    return () => controller.abort()
  }, [queryString, requestKey])

  const loading = result.key !== requestKey
  const tasks = loading ? [] : (result.data?.items ?? [])
  const totalCount = loading ? 0 : (result.data?.totalCount ?? 0)
  const totalPages = Math.max(Math.ceil(totalCount / PAGE_SIZE), 1)

  function goToPage(page) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set('page', String(page))
      return next
    })
  }

  return (
    <section>
      <header className="task-header">
        <div>
          <p className="eyebrow">{isAdmin ? 'Every task in the workspace' : 'Your tasks'}</p>
          <h1>Tasks</h1>
          <p className="task-header__meta">
            {loading ? (
              <Skeleton width="4rem" height="1.25rem" />
            ) : (
              `${totalCount} ${totalCount === 1 ? 'task' : 'tasks'}`
            )}
          </p>
        </div>
      </header>

      {result.error && !loading ? (
        <div className="list-error" role="alert">
          <WarningCircleIcon size={18} aria-hidden="true" />
          <span>{result.error}</span>
          <Button variant="secondary" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="task-table-wrap">
          <p className="visually-hidden" role="status">
            {loading ? 'Loading tasks' : ''}
          </p>
          <table className="task-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">Category</th>
                <th scope="col">Assignee</th>
                <th scope="col">Priority</th>
                <th scope="col">Status</th>
                <th scope="col">Due</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: SKELETON_ROWS }, (_, row) => (
                    <tr key={row} className="task-table__skeleton" aria-hidden="true">
                      {skeletonWidths.map((width, cell) => (
                        <td key={cell} className={cell === 0 ? 'task-table__title' : undefined}>
                          <Skeleton width={width} height="1rem" />
                        </td>
                      ))}
                    </tr>
                  ))
                : null}
              {tasks.map((task) => (
                <tr key={task.id}>
                  <td className="task-table__title">{task.title}</td>
                  <td>{task.categoryName ?? 'No category'}</td>
                  <td>{assigneeLabel(task)}</td>
                  <td>
                    <span className={`priority priority--${task.priority.toLowerCase()}`}>
                      {priorityLabel(task.priority)}
                    </span>
                  </td>
                  <td>
                    <StatusBadge status={task.status} />
                  </td>
                  <td
                    className={isOverdue(task) ? 'task-table__due is-overdue' : 'task-table__due'}
                  >
                    {formatDate(task.dueDate) ?? 'No due date'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && tasks.length === 0 ? (
            <div className="task-empty">
              <h2>No tasks yet</h2>
              <p>Tasks you create or that are assigned to you appear here.</p>
            </div>
          ) : null}
        </div>
      )}

      {!loading && totalPages > 1 ? (
        <nav className="pager" aria-label="Task pages">
          <Button
            variant="secondary"
            disabled={query.page <= 1}
            onClick={() => goToPage(query.page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {query.page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={query.page >= totalPages}
            onClick={() => goToPage(query.page + 1)}
          >
            Next
          </Button>
        </nav>
      ) : null}
    </section>
  )
}
