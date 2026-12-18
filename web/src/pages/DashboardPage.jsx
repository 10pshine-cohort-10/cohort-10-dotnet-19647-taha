import { Link } from 'react-router'
import PageHeader from '../components/PageHeader.jsx'
import StatusMarker from '../components/ui/StatusMarker.jsx'
import useAuth from '../context/useAuth.js'
import './DashboardPage.css'

const statuses = [
  { status: 'Completed', caption: 'Finished and closed' },
  { status: 'InProgress', caption: 'Being worked on' },
  { status: 'Pending', caption: 'Not started yet' },
]

function formatToday() {
  const today = new Date()
  const weekday = today.toLocaleDateString('en-GB', { weekday: 'long' })
  const dayAndMonth = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  return `${weekday}, ${dayAndMonth}`
}

// Task data arrives with the task API. Until then the dashboard says so instead of
// showing a loading state that can never finish.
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
        <section className="dashboard__summary" aria-label="Task summary">
          <div className="dashboard__stats">
            {statuses.map(({ status, caption }) => (
              <div key={status} className="dashboard__stat">
                <StatusMarker status={status} className="dashboard__stat-label" />
                <p className="dashboard__stat-value dashboard__stat-value--empty">Not available</p>
                <p className="dashboard__stat-caption">{caption}</p>
              </div>
            ))}
          </div>
          <p className="dashboard__summary-footer">
            Counts appear here once task tracking is connected.
          </p>
        </section>

        <section className="dashboard__section" aria-labelledby="due-this-week">
          <div className="section-heading">
            <h2 id="due-this-week">Due this week</h2>
            <Link to="/tasks" className="section-heading__link">
              View all tasks
            </Link>
          </div>
          <p className="dashboard__empty">
            Tasks due in the next seven days will be listed here once task tracking is connected.
          </p>
        </section>
      </div>
    </div>
  )
}
