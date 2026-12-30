import { Fingerprint } from 'lucide-react'
import { EmptyState } from '../../components/EmptyState'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { formatDate } from '../../locale'
import { removeBiometricDevice } from '../../services/api'
import { defaultDeviceLabel, registerThisDevice } from './confirm'
import { useBiometricDevices } from './useBiometricDevices'
import { useBiometricSupport } from './useBiometricSupport'

export function BiometricPanel() {
  const supported = useBiometricSupport()
  const { devices, loading, error: loadError, reload } = useBiometricDevices(supported === true)
  const [label, setLabel] = useState(() => defaultDeviceLabel())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<number | null>(null)

  if (!supported) return null

  async function onEnable(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setDone(null)
    setBusy(true)
    try {
      const device = await registerThisDevice(label.trim())
      setDone(`Se habilitó «${device.label}».`)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo habilitar la confirmación biométrica.')
    } finally {
      setBusy(false)
    }
  }

  async function onRemove(id: number) {
    try {
      await removeBiometricDevice(id)
      setConfirmId(null)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo quitar el dispositivo.')
    }
  }

  return (
    <section className="panel biometric" aria-labelledby="bio-title">
      <h2 id="bio-title">Confirmación biométrica</h2>
      <p className="hint">
        Opcional. Confirme con su huella, su rostro o Windows Hello antes de enviar una factura. Las facturas
        confirmadas así muestran la marca «Biométrica».
      </p>

      <form className="biometric__enable" onSubmit={onEnable} noValidate>
        <div className="field">
          <label htmlFor="bio-label">Nombre del dispositivo</label>
          <input id="bio-label" type="text" maxLength={100} value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <button className="btn btn--primary" type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Esperando a su dispositivo...' : 'Habilitar en este dispositivo'}
        </button>
      </form>

      {error && (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      )}
      {done && (
        <p className="notice notice--ok" role="status">
          {done}
        </p>
      )}

      <h3>Dispositivos habilitados</h3>
      {loading && <p className="loading" role="status">Cargando dispositivos...</p>}
      {loadError && (
        <p className="notice notice--error" role="alert">
          {loadError}{' '}
          <button className="link-btn" type="button" onClick={() => void reload()}>
            Reintentar
          </button>
        </p>
      )}
      {!loading && !loadError && devices.length === 0 && (
        <EmptyState icon={Fingerprint}>
          <strong>Todavía no hay dispositivos habilitados.</strong> Habilite este y, al enviar una factura, primero se le
          pedirá la biometría.
        </EmptyState>
      )}
      <ul className="sig-list">
        {devices.map((d) => (
          <li key={d.id} className="device-item">
            <div>
              <p className="sig-item__name">{d.label}</p>
              <p className="hint">
                Agregado el {formatDate(d.createdAt)}
                {' · '}
                {d.lastUsedAt ? `Último uso: ${formatDate(d.lastUsedAt)}` : 'Sin usar'}
              </p>
            </div>
            {confirmId === d.id ? (
              <div className="sig-item__confirm">
                <button className="btn btn--danger" type="button" onClick={() => void onRemove(d.id)}>
                  Sí, quitar
                </button>
                <button className="btn btn--outline" type="button" onClick={() => setConfirmId(null)}>
                  Conservar
                </button>
              </div>
            ) : (
              <button
                className="btn btn--outline"
                type="button"
                aria-label={`Quitar ${d.label}`}
                onClick={() => setConfirmId(d.id)}
              >
                Quitar
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
