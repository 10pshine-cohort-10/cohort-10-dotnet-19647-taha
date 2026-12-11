import {
  ListChecksIcon,
  PlusIcon,
  SignOutIcon,
  SquaresFourIcon,
  UserIcon,
} from '@phosphor-icons/react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import useAuth from '../context/useAuth.js'
import Footer from './Footer.jsx'
import './Layout.css'

const links = [
  { to: '/', label: 'Dashboard', icon: SquaresFourIcon, end: true },
  { to: '/tasks', label: 'Tasks', icon: ListChecksIcon, end: true },
  { to: '/tasks/new', label: 'New task', icon: PlusIcon },
  { to: '/profile', label: 'Profile', icon: UserIcon },
]

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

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
          {user && (
            <div className="navbar__user">
              <span className="navbar__user-name">{user.fullName}</span>
              <button type="button" className="navbar__logout" onClick={handleLogout}>
                <SignOutIcon size={18} aria-hidden="true" />
                Log out
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="layout__main">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
