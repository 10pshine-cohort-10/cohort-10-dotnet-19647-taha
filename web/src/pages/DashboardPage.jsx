import Panel from '../components/ui/Panel.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import './DashboardPage.css'

const statuses = ['Completed', 'In progress', 'Pending']

export default function DashboardPage() {
  return (
    <section className="dashboard">
      <h1>Dashboard</h1>
      <Panel className="dashboard__summary" aria-busy="true" aria-label="Task summary">
        {statuses.map((status) => (
          <div key={status} className="dashboard__stat">
            <span className="dashboard__stat-label">{status}</span>
            <Skeleton className="dashboard__stat-value" width="3rem" height="2.25rem" />
          </div>
        ))}
      </Panel>
    </section>
  )
}
