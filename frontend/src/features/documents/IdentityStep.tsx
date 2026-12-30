import { useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { PasswordInput } from '../../components/PasswordInput'
import { ApiError, confirmPassword } from '../../services/api'
import { confirmFile, sha256Hex } from '../biometrics/confirm'
import { useBiometricDevices } from '../biometrics/useBiometricDevices'
import { useBiometricSupport } from '../biometrics/useBiometricSupport'

export type Confirmation =
  | { method: 'webauthn'; assertion: unknown; at: number }
  | { method: 'password'; token: string; at: number }

interface Props {
  file: File | null
  confirmed: boolean
  /** Bumped by the page whenever the confirmation is discarded; resets the step's local state. */
  resetKey: number
  /** Shown after a discarded confirmation (expired, rejected). */
  notice: string | null
  onConfirmed: (c: Confirmation) => void
}

/**
 * Step 2. Biometric when the device has a user-verifying platform authenticator AND this account has a
 * registered credential; password re-entry in every other case. There is no way to skip it.
 */
export function IdentityStep({ file, confirmed, resetKey, notice, onConfirmed }: Props) {
  const support = useBiometricSupport()
  const { devices, loading } = useBiometricDevices(support === true)
  const detecting = support === null || (support === true && loading)
  const hasCredential = support === true && devices.length > 0

  return (
    <fieldset className="step">
      <legend>2. Confirmar identidad</legend>
      {notice && (
        <p className="notice notice--info" role="status">
          {notice}
        </p>
      )}
      {detecting ? (
        <p className="hint" role="status">
          Comprobando cómo puede confirmar en este dispositivo...
        </p>
      ) : (
        <Controls
          key={resetKey}
          file={file}
          confirmed={confirmed}
          startWithBiometric={hasCredential}
          offerEnableHint={support === true && !hasCredential}
          onConfirmed={onConfirmed}
        />
      )}
    </fieldset>
  )
}

interface ControlsProps {
  file: File | null
  confirmed: boolean
  startWithBiometric: boolean
  offerEnableHint: boolean
  onConfirmed: (c: Confirmation) => void
}

function Controls({ file, confirmed, startWithBiometric, offerEnableHint, onConfirmed }: ControlsProps) {
  const [useBiometric, setUseBiometric] = useState(startWithBiometric)
  const [busy, setBusy] = useState(false)
  const [bioFailure, setBioFailure] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [pwError, setPwError] = useState<string | null>(null)
  const pwRef = useRef<HTMLInputElement>(null)

  async function confirmBiometric() {
    if (!file) return
    setBusy(true)
    setBioFailure(null)
    try {
      const assertion = await confirmFile(file)
      onConfirmed({ method: 'webauthn', assertion, at: Date.now() })
    } catch (err) {
      setBioFailure(err instanceof Error ? err.message : 'No se completó la confirmación biométrica.')
    } finally {
      setBusy(false)
    }
  }

  async function submitPassword() {
    if (!file || !password || busy) return
    setBusy(true)
    setPwError(null)
    try {
      const { confirmationToken } = await confirmPassword(password, await sha256Hex(file))
      setPassword('')
      onConfirmed({ method: 'password', token: confirmationToken, at: Date.now() })
    } catch (err) {
      setPassword('')
      setPwError(err instanceof ApiError || err instanceof Error ? err.message : 'No se pudo confirmar su contraseña.')
      pwRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  function onPasswordKey(e: KeyboardEvent<HTMLInputElement>) {
    // Enter confirms the password; it must not submit the whole invoice form.
    if (e.key === 'Enter') {
      e.preventDefault()
      void submitPassword()
    }
  }

  const status = (
    <div aria-live="polite">{confirmed && <p className="status status--success">Identidad confirmada</p>}</div>
  )

  if (confirmed) return status

  if (useBiometric) {
    return (
      <>
        <button
          className="btn btn--primary"
          type="button"
          disabled={!file || busy}
          aria-busy={busy}
          onClick={() => void confirmBiometric()}
        >
          {busy ? 'Esperando a su dispositivo...' : 'Confirmar con huella o rostro'}
        </button>
        {!file && <p className="hint">Primero elija el archivo de la factura. La confirmación queda vinculada a ese archivo.</p>}
        {bioFailure && (
          <div className="notice notice--info" role="alert">
            <p>
              <strong>{bioFailure}</strong> Reintente o use su contraseña.
            </p>
            <div className="row">
              <button className="btn btn--primary" type="button" onClick={() => void confirmBiometric()}>
                Reintentar
              </button>
              <button className="btn btn--outline" type="button" onClick={() => setUseBiometric(false)}>
                Usar mi contraseña
              </button>
            </div>
          </div>
        )}
        {status}
      </>
    )
  }

  return (
    <>
      <div className="field">
        <label htmlFor="identity-password">Ingrese su contraseña para desbloquear la firma</label>
        <PasswordInput
          ref={pwRef}
          id="identity-password"
          autoComplete="current-password"
          value={password}
          disabled={!file || busy}
          aria-invalid={pwError ? true : undefined}
          aria-describedby={pwError ? 'identity-password-error' : undefined}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={onPasswordKey}
        />
        {pwError && (
          <p id="identity-password-error" className="field-error" role="alert">
            {pwError}
          </p>
        )}
      </div>
      <button
        className="btn btn--primary"
        type="button"
        disabled={!file || !password || busy}
        aria-busy={busy}
        onClick={() => void submitPassword()}
      >
        {busy ? 'Comprobando...' : 'Confirmar'}
      </button>
      {!file && <p className="hint">Primero elija el archivo de la factura. La confirmación queda vinculada a ese archivo.</p>}
      {offerEnableHint && (
        <p className="hint">
          Este dispositivo puede usar su huella o rostro. <Link to="/signatures">Habilitar huella o rostro en este dispositivo</Link>
        </p>
      )}
      {status}
    </>
  )
}
