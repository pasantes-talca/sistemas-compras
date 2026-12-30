import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, getProfile, updateProfile } from '../../services/api'
import type { Profile } from '../../services/api'

const JOB_TITLE_MAX = 80

const formatDni = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

interface FieldErrors {
  dni?: string
  jobTitle?: string
}

export function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [dni, setDni] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  function show(next: Profile) {
    setProfile(next)
    setDni(formatDni(next.dni))
    setJobTitle(next.jobTitle)
  }

  useEffect(() => {
    let cancelled = false
    getProfile()
      .then((data) => {
        if (!cancelled) show(data)
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'No se pudo cargar el perfil.')
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  function edit(field: keyof FieldErrors, value: string) {
    ;(field === 'dni' ? setDni : setJobTitle)(value)
    setErrors((prev) => ({ ...prev, [field]: undefined }))
    setSaved(false)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSaved(false)
    setSaveError(null)
    setErrors({})
    try {
      show(await updateProfile({ dni, jobTitle }))
      setSaved(true)
    } catch (err) {
      const fields = (err instanceof ApiError ? err.errors : undefined) as Record<string, string[]> | undefined
      if (fields?.dni || fields?.jobTitle) setErrors({ dni: fields.dni?.[0], jobTitle: fields.jobTitle?.[0] })
      else setSaveError(err instanceof Error ? err.message : 'No se pudo guardar el perfil.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">Cuenta</p>
        <h1>Mi perfil</h1>
        <p>El DNI y el puesto se imprimen debajo de su firma en cada factura que firme.</p>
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
      {!profile && !loadError && (
        <p className="loading" role="status">
          Cargando perfil...
        </p>
      )}

      {profile && (
        <form className="panel profile" onSubmit={(e) => void onSubmit(e)} noValidate>
          <div className="field">
            <label htmlFor="profile-name">Nombre</label>
            <input id="profile-name" type="text" value={profile.name} readOnly />
          </div>
          <div className="field">
            <label htmlFor="profile-email">Correo electrónico</label>
            <input id="profile-email" type="email" value={profile.email} readOnly />
          </div>
          <div className="field">
            <label htmlFor="profile-dni">DNI</label>
            <input
              id="profile-dni"
              type="text"
              autoComplete="off"
              value={dni}
              aria-invalid={errors.dni ? true : undefined}
              aria-describedby={errors.dni ? 'profile-dni-hint profile-dni-error' : 'profile-dni-hint'}
              onChange={(e) => edit('dni', e.target.value)}
            />
            <p id="profile-dni-hint" className="hint">
              Obligatorio para firmar. 7 u 8 dígitos, con o sin puntos.
            </p>
            {errors.dni && (
              <p id="profile-dni-error" className="field-error" role="alert">
                {errors.dni}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="profile-job-title">
              Puesto <span className="hint">(opcional)</span>
            </label>
            <input
              id="profile-job-title"
              type="text"
              autoComplete="organization-title"
              maxLength={JOB_TITLE_MAX}
              value={jobTitle}
              aria-invalid={errors.jobTitle ? true : undefined}
              aria-describedby={errors.jobTitle ? 'profile-job-title-error' : undefined}
              onChange={(e) => edit('jobTitle', e.target.value)}
            />
            {errors.jobTitle && (
              <p id="profile-job-title-error" className="field-error" role="alert">
                {errors.jobTitle}
              </p>
            )}
          </div>
          {saveError && (
            <p className="notice notice--error" role="alert">
              {saveError}
            </p>
          )}
          {saved && (
            <p className="notice notice--ok" role="status">
              Se guardaron los cambios.
            </p>
          )}
          <button className="btn btn--primary" type="submit" disabled={saving} aria-busy={saving}>
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </form>
      )}
    </>
  )
}
