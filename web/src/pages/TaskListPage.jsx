import { PlusIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { parseApiError } from '../api/errors.js'
import Button from '../components/ui/Button.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import useAuth from '../context/useAuth.js'
import StatusBadge from '../features/tasks/StatusBadge.jsx'
import TaskFilters from '../features/tasks/TaskFilters.jsx'
import { listStateFor } from '../features/tasks/listLocation.js'
import { getCategories, getTasks } from '../features/tasks/tasksApi.js'
import {
  assigneeLabel,
  formatDueDate,
  isOverdue,
  PRIORITIES,
  priorityLabel,
  TASK_STATUSES,
} from '../features/tasks/taskOptions.js'
import './TaskListPage.css'

const PAGE_SIZE = 20
const SKELETON_ROWS = 6
const skeletonWidths = ['70%', '5rem', '6rem', '3.5rem', '5.5rem', '4.5rem']

const FILTER_NAMES = ['status', 'priority', 'categoryId', 'search']

// TaskQuery's limits. URL values outside them are ignored, so the API is never sent a request it
// rejects with 400.
const MAX_PAGE = 10000
const MAX_SEARCH_LENGTH = 100
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function pick(value, options) {
  return options.some((option) => option.value === value) ? value : ''
}

// Filters live in the URL, so they survive a visit to a task and the back button.
function readFilters(searchParams) {
  return {
    status: pick(searchParams.get('status'), TASK_STATUSES),
    priority: pick(searchParams.get('priority'), PRIORITIES),
    categoryId: GUID.test(searchParams.get('categoryId') ?? '')
      ? searchParams.get('categoryId')
      : '',
    search: (searchParams.get('search') ?? '').slice(0, MAX_SEARCH_LENGTH),
  }
}

function readQuery(searchParams) {
  const page = Number(searchParams.get('page'))
  return {
    ...readFilters(searchParams),
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1,
    pageSize: PAGE_SIZE,
  }
}

export default function TaskListPage() {
  const { isAdmin } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, data: null, error: null })
  const [categories, setCategories] = useState([])

  const queryString = searchParams.toString()
  const requestKey = `${queryString}#${attempt}`
  const query = readQuery(searchParams)
  const filters = readFilters(searchParams)
  const hasFilters = Object.values(filters).some(Boolean)

  useEffect(() => {
    const controller = new AbortController()
    getCategories({ signal: controller.signal })
      .then(setCategories)
      .catch(() => {
        // The category filter just stays empty if categories can't load.
      })
    return () => controller.abort()
  }, [])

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

  const settled = result.key === requestKey
  const totalCount = settled ? (result.data?.totalCount ?? 0) : 0
  // The API serves pages up to MAX_PAGE, so the pager never offers one past it.
  const totalPages = Math.min(Math.max(Math.ceil(totalCount / PAGE_SIZE), 1), MAX_PAGE)
  // A page past the end (its last task was deleted, or an old link) shows as loading while it
  // moves to the last page, instead of saying there are no tasks.
  const pastLastPage = settled && !result.error && totalCount > 0 && query.page > totalPages
  const loading = !settled || pastLastPage
  const tasks = loading ? [] : (result.data?.items ?? [])
  const listState = listStateFor(queryString)

  useEffect(() => {
    if (!pastLastPage) return
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('page', String(totalPages))
        return next
      },
      { replace: true },
    )
  }, [pastLastPage, totalPages, setSearchParams])

  const updateFilter = useCallback(
    (name, value) => {
      setSearchParams((current) => {
        const next = new URLSearchParams(current)
        if (value) {
          next.set(name, value)
        } else {
          next.delete(name)
        }
        next.delete('page')
        return next
      })
    },
    [setSearchParams],
  )

  function clearFilters() {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      FILTER_NAMES.forEach((name) => next.delete(name))
      next.delete('page')
      return next
    })
  }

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
        <Link to="/tasks/new" state={listState} className="btn btn--primary">
          <PlusIcon size={18} aria-hidden="true" />
          New task
        </Link>
      </header>

      <TaskFilters
        filters={filters}
        categories={categories}
        onChange={updateFilter}
        onClear={clearFilters}
      />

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
                  <td className="task-table__title">
                    <Link to={`/tasks/${task.id}`} state={listState}>
                      {task.title}
                    </Link>
                  </td>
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
                    {formatDueDate(task.dueDate) ?? 'No due date'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && tasks.length === 0 ? (
            <div className="task-empty">
              {hasFilters ? (
                <>
                  <h2>No tasks match these filters</h2>
                  <p>Try another status, or clear the search.</p>
                  <Button variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                </>
              ) : (
                <>
                  <h2>No tasks yet</h2>
                  <p>Tasks you create or that are assigned to you appear here.</p>
                  <Link to="/tasks/new" state={listState} className="btn btn--primary">
                    Create your first task
                  </Link>
                </>
              )}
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
