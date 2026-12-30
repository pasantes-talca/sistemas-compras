import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { FilePlus2, FileSignature, LogOut, Menu, Moon, PenLine, Send, Sun, UserRound, Users, X } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { useTheme } from './theme'

const NAV_ITEMS = [
  { to: '/documents/new', label: 'Nueva factura', Icon: FilePlus2 },
  { to: '/documents', label: 'Enviadas', Icon: Send },
  { to: '/signatures', label: 'Mi firma', Icon: PenLine },
  { to: '/profile', label: 'Mi perfil', Icon: UserRound },
]

const SUPERUSER_NAV_ITEMS = [{ to: '/users', label: 'Usuarios', Icon: Users }]

export function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { theme, toggle } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const navItems = user?.isSuperuser ? [...NAV_ITEMS, ...SUPERUSER_NAV_ITEMS] : NAV_ITEMS
  const dark = theme === 'dark'
  const initial = user?.name?.trim().charAt(0).toUpperCase() ?? ''

  return (
    <div className="shell">
      <a className="skip-link" href="#main">Saltar al contenido</a>
      <aside id="sidebar" className={`sidebar${menuOpen ? ' is-open' : ''}`}>
        <div className="sidebar__head">
          <p className="brand">
            <span className="brand__mark" aria-hidden="true">
              <FileSignature size={20} />
            </span>
            Invoice Desk
          </p>
          <button
            className="icon-btn sidebar__close"
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setMenuOpen(false)}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Principal" className="sidebar__nav">
          {navItems.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} end className="nav-item" onClick={() => setMenuOpen(false)}>
              <Icon size={18} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      {menuOpen && <div className="overlay" aria-hidden="true" onClick={() => setMenuOpen(false)} />}

      <div className="shell__body">
        <header className="topbar">
          <button
            className="icon-btn topbar__menu"
            type="button"
            aria-label="Abrir menú"
            aria-expanded={menuOpen}
            aria-controls="sidebar"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <div className="topbar__user">
            <button
              className="icon-btn"
              type="button"
              aria-label={dark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              onClick={toggle}
            >
              {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
            <div className="user-chip">
              <span className="user-chip__avatar" aria-hidden="true">{initial}</span>
              <span className="topbar__name">{user?.name}</span>
            </div>
            <button
              className="btn btn--ghost btn--sm"
              type="button"
              onClick={() => {
                logout()
                navigate('/login')
              }}
            >
              <LogOut size={16} aria-hidden="true" />
              Cerrar sesión
            </button>
          </div>
        </header>
        <main id="main" className="content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
