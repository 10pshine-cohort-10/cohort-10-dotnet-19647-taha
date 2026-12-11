import { ListChecksIcon, PlusIcon, SquaresFourIcon, UserIcon } from '@phosphor-icons/react'
import { NavLink, Outlet } from 'react-router'
import Footer from './Footer.jsx'
import './Layout.css'

const links = [
  { to: '/', label: 'Dashboard', icon: SquaresFourIcon, end: true },
  { to: '/tasks', label: 'Tasks', icon: ListChecksIcon, end: true },
  { to: '/tasks/new', label: 'New task', icon: PlusIcon },
  { to: '/profile', label: 'Profile', icon: UserIcon },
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
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="navbar__link">
                <Icon size={18} aria-hidden="true" />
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
