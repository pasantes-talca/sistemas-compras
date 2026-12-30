import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../../services/api'

export const PASSWORD_HINT = 'Al menos 8 caracteres. No use solo números ni una contraseña común.'

/** Form values plus the server's answer: errors go to their fields, anything else to one notice. */
export function useServerForm<T extends Record<string, string>>(initial: T, save: (values: T) => Promise<void>) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function bind(name: keyof T & string) {
    return {
      name,
      value: values[name],
      error: errors[name],
      onChange: (e: { target: { value: string } }) => {
        setValues((prev) => ({ ...prev, [name]: e.target.value }))
        setErrors((prev) => ({ ...prev, [name]: undefined }))
      },
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    setFormError(null)
    try {
      await save(values)
    } catch (err) {
      const server = (err instanceof ApiError ? err.errors : undefined) as Record<string, string[]> | undefined
      const known = Object.entries(server ?? {}).filter(([name]) => name in values)
      if (known.length) {
        setErrors(Object.fromEntries(known.map(([name, list]) => [name, list.join(' ')])) as typeof errors)
      } else {
        setFormError(err instanceof Error ? err.message : 'No se pudieron guardar los cambios.')
      }
      setSaving(false)
    }
  }

  return { bind, onSubmit, formError, saving }
}
