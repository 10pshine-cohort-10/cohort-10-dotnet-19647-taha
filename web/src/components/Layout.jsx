import { useRef, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import useAuth from '../context/useAuth.js'
import { initialOf } from '../features/users/userFormat.js'
import Footer from './Footer.jsx'
import InlineConfirm from './InlineConfirm.jsx'
import Logo from './Logo.jsx'
import './Layout.css'

const links = [
  { to: '/', label: 'Overview', end: true },
  { to: '/tasks', label: 'Tasks', end: true },
  { to: '/tasks/new', label: 'New task' },
  { to: '/users', label: 'Users', adminOnly: true },
]

export default function Layout() {
  const { user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const [confirmingLogout, setConfirmingLogout] = useState(false)
  const logoutButtonRef = useRef(null)
  // Hiding the link is only for the menu; the route itself is guarded too.
  const visibleLinks = links.filter((link) => !link.adminOnly || isAdmin)

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  function cancelLogout() {
    setConfirmingLogout(false)
    logoutButtonRef.current?.focus()
  }

  return (
    <div className="page-frame">
      <header className="navbar">
        <div className="navbar__inner">
          <Link to="/" className="navbar__brand" aria-label="Taskify overview">
            <Logo />
          </Link>
          <nav className="navbar__nav" aria-label="Main">
            {visibleLinks.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end} className="navbar__link">
                {label}
              </NavLink>
            ))}
          </nav>
          {user && (
            <div className="navbar__user">
              <NavLink to="/profile" className="navbar__account">
                <span className="navbar__avatar" aria-hidden="true">
                  {initialOf(user.fullName?.trim() || user.email)}
                </span>
                <span className="navbar__account-text">
                  <span className="navbar__account-name">{user.fullName}</span>
                  <span className="navbar__account-role">{isAdmin ? 'Admin' : 'User'}</span>
                </span>
              </NavLink>
              <button
                ref={logoutButtonRef}
                type="button"
                className="navbar__logout"
                onClick={() => setConfirmingLogout(true)}
              >
                Log out
              </button>
            </div>
          )}
        </div>
      </header>
      {confirmingLogout ? (
        <div className="layout__confirm">
          <InlineConfirm
            title="Log out on this device?"
            confirmLabel="Log out"
            cancelLabel="Stay signed in"
            onConfirm={handleLogout}
            onCancel={cancelLogout}
          >
            <p>You will need your email and password to sign in again.</p>
          </InlineConfirm>
        </div>
      ) : null}
      <main className="layout__main">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
