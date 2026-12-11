import { NavLink, useLocation } from 'react-router'
import Footer from './Footer.jsx'
import Logo from './Logo.jsx'
import StatusMarker from './ui/StatusMarker.jsx'
import './AuthLayout.css'

const statuses = [
  { status: 'Pending', description: 'Assigned but not started yet.' },
  { status: 'InProgress', description: 'Someone is working on it now.' },
  { status: 'Completed', description: 'Finished and closed.' },
]

const tabs = [
  { to: '/login', label: 'Sign in' },
  { to: '/signup', label: 'Create account' },
]

export default function AuthLayout({ title, subtitle, children }) {
  const from = useLocation().state?.from
  const tabState = from ? { from } : undefined

  return (
    <div className="page-frame">
      <header className="auth-topbar">
        <div className="auth-topbar__inner">
          <Logo />
        </div>
      </header>
      <main className="auth-layout">
        <aside className="auth-layout__aside">
          <div className="auth-layout__intro">
            <p className="eyebrow">Task management for small teams</p>
            <p className="auth-layout__headline">
              Every task, <em>accounted for.</em>
            </p>
            <p className="auth-layout__lead">
              Create tasks with priorities, categories and due dates, assign them to teammates, and
              follow progress on one quiet dashboard.
            </p>
          </div>
          <section className="auth-layout__statuses" aria-labelledby="auth-statuses-title">
            <h2 id="auth-statuses-title" className="auth-layout__statuses-title">
              How a task moves
            </h2>
            <ul className="auth-layout__status-list">
              {statuses.map(({ status, description }) => (
                <li key={status} className="auth-layout__status">
                  <StatusMarker status={status} className="auth-layout__status-name" />
                  <span className="auth-layout__status-text">{description}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
        <div className="auth-layout__content">
          <div className="auth-layout__card">
            <nav className="auth-tabs" aria-label="Account">
              {tabs.map(({ to, label }) => (
                <NavLink key={to} to={to} state={tabState} className="auth-tabs__link">
                  {label}
                </NavLink>
              ))}
            </nav>
            <h1 className="auth-layout__title">{title}</h1>
            {subtitle && <p className="auth-layout__subtitle">{subtitle}</p>}
            {children}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}
