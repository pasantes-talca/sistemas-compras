import { setUserPassword } from '../../services/api'
import type { ManagedUser } from '../../services/api'
import { Field } from './Field'
import { PASSWORD_HINT, useServerForm } from './useServerForm'

interface Props {
  user: ManagedUser
  onSaved: () => void
  onCancel: () => void
}

export function ResetPasswordForm({ user, onSaved, onCancel }: Props) {
  const { bind, onSubmit, formError, saving } = useServerForm({ password: '' }, async ({ password }) => {
    await setUserPassword(user.id, password)
    onSaved()
  })

  return (
    <form
      className="panel profile users__form"
      aria-labelledby="password-form-title"
      onSubmit={(e) => void onSubmit(e)}
      noValidate
    >
      <h2 id="password-form-title">
        Restablecer contraseña de {user.firstName} {user.lastName}
      </h2>
      <p className="hint">Las sesiones ya abiertas siguen activas hasta que vencen.</p>
      <Field
        id="reset-password"
        label="Contraseña nueva"
        type="password"
        autoComplete="new-password"
        autoFocus
        hint={PASSWORD_HINT}
        {...bind('password')}
      />
      {formError && (
        <p className="notice notice--error" role="alert">
          {formError}
        </p>
      )}
      <div className="row">
        <button className="btn btn--primary" type="submit" disabled={saving} aria-busy={saving}>
          {saving ? 'Guardando...' : 'Guardar contraseña'}
        </button>
        <button className="btn btn--outline" type="button" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
