import Footer from './Footer.jsx'
import Badge from './ui/Badge.jsx'
import Panel from './ui/Panel.jsx'
import './AuthLayout.css'

const statuses = [
  { label: 'Pending', tone: 'brass', description: 'Assigned but not started yet.' },
  { label: 'In progress', tone: 'green', description: 'Someone is working on it now.' },
  { label: 'Completed', tone: 'neutral', description: 'Finished and closed.' },
]

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="page-frame">
      <main className="auth-layout">
        <aside className="auth-layout__aside">
          <p className="auth-layout__brand">Task Manager</p>
          <p className="auth-layout__lead">
            Assign tasks, set priorities and due dates, and see where each one stands.
          </p>
          <ul className="auth-layout__statuses">
            {statuses.map(({ label, tone, description }) => (
              <li key={label} className="auth-layout__status">
                <Badge tone={tone}>{label}</Badge>
                <span>{description}</span>
              </li>
            ))}
          </ul>
        </aside>
        <div className="auth-layout__content">
          <Panel className="auth-layout__card">
            <h1 className="auth-layout__title">{title}</h1>
            {subtitle && <p className="auth-layout__subtitle">{subtitle}</p>}
            {children}
          </Panel>
        </div>
      </main>
      <Footer />
    </div>
  )
}
