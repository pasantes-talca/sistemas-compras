import { useEffect, useRef, useState } from 'react'
import type { ManagedUser } from '../../services/api'

interface Props {
  user: ManagedUser
  isSelf: boolean
  onEdit: () => void
  onResetPassword: () => void
  onSetActive: (isActive: boolean) => Promise<void>
}

/** Row actions. Activation changes need a second, inline confirmation. */
export function UserActions({ user, isSelf, onEdit, onResetPassword, onSetActive }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const name = `${user.firstName} ${user.lastName}`.trim()
  const verb = user.isActive ? 'Desactivar' : 'Activar'

  useEffect(() => {
    if (confirming || !restoreFocus.current) return
    restoreFocus.current = false
    toggle.current?.focus()
  }, [confirming])

  function close() {
    restoreFocus.current = true
    setConfirming(false)
  }

  async function confirm() {
    setBusy(true)
    await onSetActive(!user.isActive)
    setBusy(false)
    close()
  }

  if (confirming) {
    return (
      <div
        className="user-actions"
        role="group"
        aria-label={`${verb} a ${name}`}
        onKeyDown={(e) => e.key === 'Escape' && !busy && close()}
      >
        <p>
          ¿{verb} a {name}? {user.isActive ? 'No podrá iniciar sesión.' : 'Podrá iniciar sesión de nuevo.'}
        </p>
        <button
          className={`btn ${user.isActive ? 'btn--danger' : 'btn--primary'}`}
          type="button"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void confirm()}
        >
          {busy ? 'Guardando...' : `Sí, ${verb.toLowerCase()}`}
        </button>
        <button className="btn btn--outline" type="button" autoFocus disabled={busy} onClick={close}>
          Cancelar
        </button>
      </div>
    )
  }

  return (
    <div className="user-actions">
      <button className="btn btn--outline" type="button" aria-label={`Editar a ${name}`} onClick={onEdit}>
        Editar
      </button>
      <button className="btn btn--outline" type="button" aria-label={`Restablecer contraseña de ${name}`} onClick={onResetPassword}>
        Restablecer contraseña
      </button>
      {isSelf ? (
        <span className="hint">Su cuenta no se puede desactivar.</span>
      ) : (
        <button
          ref={toggle}
          className="btn btn--ghost"
          type="button"
          aria-label={`${verb} a ${name}`}
          onClick={() => setConfirming(true)}
        >
          {verb}
        </button>
      )}
    </div>
  )
}
