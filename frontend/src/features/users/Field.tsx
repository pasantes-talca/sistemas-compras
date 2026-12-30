import type { ComponentPropsWithRef, ReactNode } from 'react'
import { PasswordInput } from '../../components/PasswordInput'

type Props = ComponentPropsWithRef<'input'> & {
  id: string
  label: ReactNode
  error?: string
  hint?: string
}

/** Labelled input with its hint and server error. `type="password"` adds the show/hide toggle. */
export function Field({ id, label, error, hint, type = 'text', ...input }: Props) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  const props = {
    ...input,
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {type === 'password' ? <PasswordInput {...props} /> : <input {...props} type={type} />}
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
