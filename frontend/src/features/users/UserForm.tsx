import { createUser, updateUser } from '../../services/api'
import type { ManagedUser } from '../../services/api'
import { Field } from './Field'
import { PASSWORD_HINT, useServerForm } from './useServerForm'

const formatDni = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

interface Props {
  /** The account being edited; omit to create one. */
  user?: ManagedUser
  onSaved: (saved: ManagedUser) => void
  onCancel: () => void
}

export function UserForm({ user, onSaved, onCancel }: Props) {
  const initial = {
    email: user?.email ?? '',
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    dni: formatDni(user?.dni ?? ''),
    jobTitle: user?.jobTitle ?? '',
    password: '',
  }
  const { bind, onSubmit, formError, saving } = useServerForm(initial, async ({ password, ...fields }) => {
    onSaved(user ? await updateUser(user.id, fields) : await createUser({ ...fields, password }))
  })
  const title = user ? `Editar a ${user.firstName} ${user.lastName}`.trim() : 'Nuevo usuario'

  return (
    <form
      className="panel profile users__form"
      aria-labelledby="user-form-title"
      onSubmit={(e) => void onSubmit(e)}
      noValidate
    >
      <h2 id="user-form-title">{title}</h2>
      <Field id="user-email" label="Correo electrónico" type="email" autoComplete="off" autoFocus {...bind('email')} />
      <Field id="user-first-name" label="Nombre" autoComplete="off" {...bind('firstName')} />
      <Field id="user-last-name" label="Apellido" autoComplete="off" {...bind('lastName')} />
      <Field
        id="user-dni"
        label={<>DNI <span className="hint">(opcional)</span></>}
        hint="Necesario para que la persona pueda firmar."
        autoComplete="off"
        {...bind('dni')}
      />
      <Field
        id="user-job-title"
        label={<>Puesto <span className="hint">(opcional)</span></>}
        autoComplete="off"
        maxLength={80}
        {...bind('jobTitle')}
      />
      {!user && (
        <Field
          id="user-password"
          label="Contraseña inicial"
          type="password"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          {...bind('password')}
        />
      )}
      {formError && (
        <p className="notice notice--error" role="alert">
          {formError}
        </p>
      )}
      <div className="row">
        <button className="btn btn--primary" type="submit" disabled={saving} aria-busy={saving}>
          {saving ? 'Guardando...' : user ? 'Guardar cambios' : 'Crear usuario'}
        </button>
        <button className="btn btn--outline" type="button" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
