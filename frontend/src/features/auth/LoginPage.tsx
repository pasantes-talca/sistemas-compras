import { useState } from 'react'
import { FileSignature } from 'lucide-react'
import type { FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { PasswordInput } from '../../components/PasswordInput'
import { useAuth } from './AuthContext'

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/documents/new'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (user) return <Navigate to={from} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(email, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inténtelo de nuevo.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login">
      <div className="login__card">
        <section className="login__intro" aria-labelledby="login-title">
          <p className="brand brand--large">
            <span className="brand__mark" aria-hidden="true">
              <FileSignature size={20} />
            </span>
            Invoice Desk
          </p>
          <h1 id="login-title">Envíe facturas firmadas por correo.</h1>
          <p className="login__lead">
            Adjunte la factura y estámpele su firma guardada. El PDF firmado llega al
            buzón de facturas en cuanto la envía.
          </p>
        </section>

        <section className="login__panel" aria-label="Iniciar sesión">
          <form onSubmit={onSubmit} noValidate>
            <h2>Iniciar sesión</h2>
            <div className="field">
              <label htmlFor="email">Correo laboral</label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">Contraseña</label>
              <PasswordInput
                id="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {error && (
              <p className="notice notice--error" role="alert">
                <strong>No se pudo iniciar sesión.</strong> {error}
              </p>
            )}
            <button className="btn btn--primary btn--block" type="submit" disabled={submitting} aria-busy={submitting}>
              {submitting ? 'Iniciando sesión...' : 'Iniciar sesión'}
            </button>
          </form>
        </section>
      </div>
    </main>
  )
}
