import { useEffect, useRef, useState } from 'react'
import { Users } from 'lucide-react'
import { EmptyState } from '../../components/EmptyState'
import { listUsers, updateUser } from '../../services/api'
import type { ManagedUser } from '../../services/api'
import { useAuth } from '../auth/AuthContext'
import { ResetPasswordForm } from './ResetPasswordForm'
import { UserActions } from './UserActions'
import { UserForm } from './UserForm'

type Panel = { kind: 'create' } | { kind: 'edit' | 'password'; user: ManagedUser }

const fullName = (u: ManagedUser) => `${u.firstName} ${u.lastName}`.trim()
const formatDni = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

export function UsersPage() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState<ManagedUser[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const opener = useRef<HTMLElement | null>(null)

  useEffect(() => {
    let cancelled = false
    listUsers()
      .then((data) => {
        if (!cancelled) setUsers(data)
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'No se pudieron cargar los usuarios.')
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  function open(next: Panel) {
    opener.current = document.activeElement as HTMLElement | null
    setNotice(null)
    setActionError(null)
    setPanel(next)
  }

  function close(message?: string) {
    setPanel(null)
    if (message) setNotice(message)
    opener.current?.focus()
  }

  function store(saved: ManagedUser) {
    setUsers((prev) =>
      [...(prev ?? []).filter((u) => u.id !== saved.id), saved].sort((a, b) =>
        fullName(a).localeCompare(fullName(b), 'es'),
      ),
    )
  }

  async function setActive(target: ManagedUser, isActive: boolean) {
    setNotice(null)
    setActionError(null)
    try {
      store(await updateUser(target.id, { isActive }))
      setNotice(`Se ${isActive ? 'activó' : 'desactivó'} la cuenta de ${fullName(target)}.`)
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo cambiar el estado de la cuenta.')
    }
  }

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">Administración</p>
        <h1>Usuarios</h1>
        <p>Las cuentas no se eliminan, se desactivan: las facturas firmadas conservan a quien las envió.</p>
      </header>

      {loadError && (
        <p className="notice notice--error" role="alert">
          {loadError}{' '}
          <button
            className="link-btn"
            type="button"
            onClick={() => {
              setLoadError(null)
              setAttempt((n) => n + 1)
            }}
          >
            Reintentar
          </button>
        </p>
      )}
      {!users && !loadError && (
        <p className="loading" role="status">
          Cargando usuarios...
        </p>
      )}
      {notice && (
        <p className="notice notice--ok" role="status">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="notice notice--error" role="alert">
          {actionError}
        </p>
      )}

      {users && (
        <div className="users__toolbar">
          <button className="btn btn--primary" type="button" onClick={() => open({ kind: 'create' })}>
            Nuevo usuario
          </button>
        </div>
      )}
      {panel?.kind === 'create' && (
        <UserForm
          onCancel={() => close()}
          onSaved={(saved) => {
            store(saved)
            close(`Se creó la cuenta de ${fullName(saved)}.`)
          }}
        />
      )}
      {panel?.kind === 'edit' && (
        <UserForm
          key={panel.user.id}
          user={panel.user}
          onCancel={() => close()}
          onSaved={(saved) => {
            store(saved)
            close('Se guardaron los cambios.')
          }}
        />
      )}
      {panel?.kind === 'password' && (
        <ResetPasswordForm
          key={panel.user.id}
          user={panel.user}
          onCancel={() => close()}
          onSaved={() => close(`Se restableció la contraseña de ${fullName(panel.user)}.`)}
        />
      )}

      {users?.length === 0 && (
        <EmptyState icon={Users}>
          <strong>Todavía no hay usuarios.</strong>
        </EmptyState>
      )}
      {users && users.length > 0 && (
        <div className="table-wrap">
          <table className="table table--users">
            <caption className="sr-only">Usuarios</caption>
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Correo electrónico</th>
                <th scope="col">DNI</th>
                <th scope="col">Puesto</th>
                <th scope="col">Estado</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td data-label="Nombre" className="table__wrapping">{fullName(u)}</td>
                  <td data-label="Correo electrónico" className="table__wrapping">{u.email}</td>
                  <td data-label="DNI">{u.dni ? formatDni(u.dni) : '-'}</td>
                  <td data-label="Puesto" className="table__wrapping">{u.jobTitle || '-'}</td>
                  <td data-label="Estado">
                    <span className={`status status--${u.isActive ? 'success' : 'warning'}`}>
                      {u.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td data-label="Acciones">
                    <UserActions
                      user={u}
                      isSelf={u.id === me?.id}
                      onEdit={() => open({ kind: 'edit', user: u })}
                      onResetPassword={() => open({ kind: 'password', user: u })}
                      onSetActive={(isActive) => setActive(u, isActive)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
