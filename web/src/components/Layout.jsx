import { NavLink, Outlet } from 'react-router'
import Footer from './Footer.jsx'
import './Layout.css'

const links = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/tasks', label: 'Tasks', end: true },
  { to: '/tasks/new', label: 'New task' },
  { to: '/profile', label: 'Profile' },
]

export default function Layout() {
  return (
    <div className="page-frame">
      <header className="navbar">
        <div className="navbar__inner">
          <NavLink to="/" end className="navbar__brand">
            Task Manager
          </NavLink>
          <nav className="navbar__nav" aria-label="Main">
            {links.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end} className="navbar__link">
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="layout__main">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
