import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { signOut } from 'firebase/auth'
import { auth } from '../services/firebase'

const links = [
  { to: '/dashboard', label: 'Dashboard', icon: 'grid' },
  { to: '/inventory', label: 'Inventory', icon: 'box' },
  { to: '/reports', label: 'Report', icon: 'chart' },
  { to: '/sales', label: 'Sales', icon: 'cart' },
]

function NavIcon({ name }) {
  if (name === 'grid') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></svg>
  }
  if (name === 'box') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 7 9-4 9 4-9 4-9-4Z" /><path d="m3 7 9 4 9-4v10l-9 4-9-4V7Zm9 4v10" /></svg>
  }
  if (name === 'chart') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10m5 10V4m6 16v-7m5 7V7" /></svg>
  }
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="20" r="1" /><circle cx="18" cy="20" r="1" /><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L21 8H6" /></svg>
}

export default function Navbar() {
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  async function handleLogout() {
    setLogoutError('')
    try {
      await signOut(auth)
      setIsOpen(false)
      navigate('/login', { replace: true })
    } catch {
      setLogoutError('Could not log out. Please try again.')
    }
  }

  return (
    <>
      <button
        type="button"
        className={`menu-toggle${isOpen ? ' open' : ''}`}
        aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={isOpen}
        aria-controls="main-navigation-drawer"
        onClick={() => setIsOpen((open) => !open)}
      >
        <span />
        <span />
        <span />
      </button>

      {isOpen && (
        <button
          type="button"
          className="navigation-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside
        id="main-navigation-drawer"
        className={`sidebar${isOpen ? ' is-open' : ''}`}
        aria-hidden={!isOpen}
      >
        <div className="sidebar-brand" aria-label="Smart Inventory">
          <div className="sidebar-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" />
              <path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v8.5" />
            </svg>
          </div>
          <span>Smart Inventory</span>
        </div>

        <nav className="bubble-nav" aria-label="Main navigation">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={() => setIsOpen(false)}
              className={({ isActive }) => `bubble-nav-item${isActive ? ' active' : ''}`}
            >
              <NavIcon name={link.icon} />
              <span>{link.label}</span>
            </NavLink>
          ))}
          {logoutError && <p className="logout-error" role="alert">{logoutError}</p>}
          <button type="button" className="bubble-nav-item logout-button" onClick={handleLogout}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M14 8l4 4-4 4m4-4H8" />
            </svg>
            <span>Log out</span>
          </button>
        </nav>
      </aside>
    </>
  )
}
