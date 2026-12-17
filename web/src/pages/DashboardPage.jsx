import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import PageHeader from '../components/PageHeader.jsx'
import Button from '../components/ui/Button.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import { parseApiError } from '../api/errors.js'
import useAuth from '../context/useAuth.js'
import { getTaskStats } from '../features/dashboard/dashboardApi.js'
import './DashboardPage.css'

const statuses = [
  { key: 'completed', label: 'Completed', caption: 'Finished and closed' },
  { key: 'inProgress', label: 'In progress', caption: 'Being worked on' },
  { key: 'pending', label: 'Pending', caption: 'Not started yet' },
]

const LOAD_ERROR = 'Could not load task counts. Try again.'

function formatToday() {
  const today = new Date()
  const weekday = today.toLocaleDateString('en-GB', { weekday: 'long' })
  const dayAndMonth = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  return `${weekday}, ${dayAndMonth}`
}

function formatTotal(total) {
  return total === 1 ? '1 task in total.' : `${total} tasks in total.`
}

export default function DashboardPage() {
  const { user, isAdmin } = useAuth()
  const firstName = user?.fullName?.trim().split(/\s+/)[0]
  const [state, setState] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const loading = state.status === 'loading'

  useEffect(() => {
    const controller = new AbortController()

    getTaskStats({ signal: controller.signal })
      .then((stats) => setState({ status: 'ready', stats }))
      .catch((error) => {
        // Leaving the page aborts the request; that is not an error to show.
        if (controller.signal.aborted) return
        setState({ status: 'error', message: parseApiError(error, [], LOAD_ERROR).message })
      })

    return () => controller.abort()
  }, [attempt])

  function retry() {
    setState({ status: 'loading' })
    setAttempt((current) => current + 1)
  }

  return (
    <div className="dashboard">
      <PageHeader
        eyebrow={formatToday()}
        title={
          firstName ? (
            <>
              Welcome back, <em>{firstName}</em>
            </>
          ) : (
            'Welcome back'
          )
        }
        description="See how many tasks are pending, in progress and completed."
        actions={
          <Link to="/tasks/new" className="btn btn--primary">
            New task
          </Link>
        }
      />

      <div className="container dashboard__body">
        <section className="dashboard__summary" aria-labelledby="task-summary" aria-busy={loading}>
          <p className="visually-hidden" role="status">
            {loading ? 'Loading task counts' : ''}
          </p>
          <div className="dashboard__summary-header">
            <h2 id="task-summary" className="dashboard__summary-title">
              Tasks by status
            </h2>
            <p className="dashboard__summary-subtitle">
              {isAdmin ? 'Tasks across all users' : 'Tasks you created or that are assigned to you'}
            </p>
          </div>

          {state.status === 'error' ? (
            <div className="dashboard__error" role="alert">
              <p>{state.message}</p>
              <Button variant="secondary" onClick={retry}>
                Try again
              </Button>
            </div>
          ) : (
            <>
              <div className="dashboard__stats">
                {statuses.map(({ key, label, caption }) => (
                  <div key={key} className="dashboard__stat">
                    <p className="dashboard__stat-label">
                      <span
                        className={`dashboard__swatch dashboard__swatch--${key}`}
                        aria-hidden="true"
                      />
                      {label}
                    </p>
                    <p className="dashboard__stat-value">
                      {loading ? <Skeleton width="3rem" height="2.25rem" /> : state.stats[key]}
                    </p>
                    <p className="dashboard__stat-caption">{caption}</p>
                  </div>
                ))}
              </div>
              <p className="dashboard__summary-footer">
                {loading ? (
                  <Skeleton width="8rem" height="1.25rem" />
                ) : (
                  <span>{formatTotal(state.stats.total)}</span>
                )}
                <Link to="/tasks" className="dashboard__summary-link">
                  View all tasks
                </Link>
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
