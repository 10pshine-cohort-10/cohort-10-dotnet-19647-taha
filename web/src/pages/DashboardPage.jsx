import { Link } from 'react-router'
import PageHeader from '../components/PageHeader.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import StatusMarker from '../components/ui/StatusMarker.jsx'
import useAuth from '../context/useAuth.js'
import './DashboardPage.css'

const statuses = [
  { status: 'Completed', caption: 'Finished and closed' },
  { status: 'InProgress', caption: 'Being worked on' },
  { status: 'Pending', caption: 'Not started yet' },
]

const placeholderRows = [1, 2, 3]

function formatToday() {
  const today = new Date()
  const weekday = today.toLocaleDateString('en-GB', { weekday: 'long' })
  const dayAndMonth = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  return `${weekday}, ${dayAndMonth}`
}

export default function DashboardPage() {
  const { user } = useAuth()
  const firstName = user?.fullName?.trim().split(/\s+/)[0]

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
        description="See how many tasks are pending, in progress and completed, and what is due next."
        actions={
          <Link to="/tasks/new" className="btn btn--primary">
            New task
          </Link>
        }
      />

      <div className="container dashboard__body">
        <section className="dashboard__summary" aria-label="Task summary" aria-busy="true">
          <p className="visually-hidden">Loading task counts</p>
          <div className="dashboard__stats">
            {statuses.map(({ status, caption }) => (
              <div key={status} className="dashboard__stat">
                <StatusMarker status={status} className="dashboard__stat-label" />
                <Skeleton className="dashboard__stat-value" width="2.5rem" height="3.25rem" />
                <div className="dashboard__stat-footer">
                  <span>{caption}</span>
                  <Skeleton width="2.25rem" height="0.875rem" />
                </div>
              </div>
            ))}
          </div>
          <div className="dashboard__summary-footer">
            <Skeleton height="0.375rem" />
            <Skeleton width="9rem" height="0.75rem" />
          </div>
        </section>

        <section className="dashboard__section" aria-labelledby="due-this-week" aria-busy="true">
          <div className="section-heading">
            <h2 id="due-this-week">Due this week</h2>
            <Link to="/tasks" className="section-heading__link">
              View all tasks
            </Link>
          </div>
          <ul className="dashboard__due-list">
            {placeholderRows.map((row) => (
              <li key={row} className="dashboard__due-item">
                <div className="dashboard__due-date">
                  <Skeleton width="2rem" height="1.75rem" />
                  <Skeleton width="1.75rem" height="0.625rem" />
                </div>
                <div className="dashboard__due-text">
                  <Skeleton width="60%" height="1rem" />
                  <Skeleton width="40%" height="0.75rem" />
                </div>
                <Skeleton width="4rem" height="1.5rem" />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
