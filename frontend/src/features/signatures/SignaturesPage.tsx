import { PenLine } from 'lucide-react'
import { EmptyState } from '../../components/EmptyState'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { formatDate } from '../../locale'
import { createSignature, deleteSignature } from '../../services/api'
import { DrawingPad } from './DrawingPad'
import type { DrawingPadHandle } from './DrawingPad'
import { PhotoSignatureForm } from './PhotoSignatureForm'
import { DrawGuide } from './SignatureGuides'
import { BiometricPanel } from '../biometrics/BiometricPanel'
import { trimCanvas } from './trimCanvas'
import { MAX_SIGNATURE_NAME, validateSignatureInput } from './validation'
import { useSignatures } from './useSignatures'
import { signatureConflictMessage } from './conflict'

export function SignaturesPage() {
  const pad = useRef<DrawingPadHandle | null>(null)
  const { signature, loading, loaded, error: loadError, reload } = useSignatures()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [mode, setMode] = useState<'draw' | 'photo'>('draw')

  const isReplacing = replacing && signature !== null
  // Stays mounted through a conflict reload, so the drawing survives it.
  const showCreation = loaded && (signature === null || replacing)

  function startReplacing() {
    setReplacing(true)
    setName(signature?.name ?? '')
    setError(null)
    setSaved(null)
    setConfirming(false)
  }

  function stopReplacing() {
    setReplacing(false)
    setName('')
    setError(null)
  }

  async function onConflict() {
    await reload()
    setReplacing(true)
  }

  async function onSaved(savedName: string) {
    setSaved(`Se guardó «${savedName}».`)
    stopReplacing()
    pad.current?.clear()
    await reload()
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setSaved(null)
    const problem = validateSignatureInput(name, pad.current?.isEmpty() ?? true)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setSaving(true)
    try {
      const canvas = trimCanvas(pad.current!.getCanvas())
      await createSignature(name, canvas.toDataURL('image/png'), signature?.id)
      await onSaved(name.trim())
    } catch (err) {
      const conflict = signatureConflictMessage(err)
      if (conflict) await onConflict()
      setError(conflict ?? (err instanceof Error ? err.message : 'No se pudo guardar la firma.'))
    } finally {
      setSaving(false)
    }
  }

  async function onDelete(id: string) {
    setSaved(null)
    setDeleteError(null)
    try {
      await deleteSignature(id)
      stopReplacing()
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'No se pudo eliminar la firma.')
    }
    setConfirming(false)
    // Also after a failure: the signature may have changed in another session.
    await reload()
  }

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">Cuenta</p>
        <h1>Mi firma</h1>
        <p>Cree su firma una vez y se usará en cada factura que envíe.</p>
      </header>

      {saved && (
        <p className="notice notice--ok" role="status">
          {saved}
        </p>
      )}

      <div className="split">
        {showCreation && (
          <section className="panel" aria-labelledby="draw-title">
            <h2 id="draw-title">{isReplacing ? 'Reemplazar firma' : 'Crear firma'}</h2>
            {isReplacing && (
              <p className="notice notice--info">
                La nueva firma reemplazará a la actual. Las facturas ya firmadas no cambian.
              </p>
            )}
            <div className="mode-switch" role="group" aria-label="Cómo crear la firma">
              <button
                type="button"
                className="btn btn--outline"
                aria-pressed={mode === 'draw'}
                onClick={() => setMode('draw')}
              >
                Dibujar
              </button>
              <button
                type="button"
                className="btn btn--outline"
                aria-pressed={mode === 'photo'}
                onClick={() => setMode('photo')}
              >
                Desde una foto
              </button>
            </div>
            {mode === 'photo' && (
              <PhotoSignatureForm
                onSaved={onSaved}
                replaceId={signature?.id}
                initialName={isReplacing ? signature.name : ''}
                onConflict={onConflict}
              />
            )}
            <form onSubmit={onSave} noValidate hidden={mode !== 'draw'}>
              <DrawGuide />
              <DrawingPad ref={pad} describedBy="draw-guide" />
              <div className="pad__actions">
                <button
                  className="btn btn--outline"
                  type="button"
                  onClick={() => {
                    pad.current?.clear()
                    setError(null)
                  }}
                >
                  Borrar dibujo
                </button>
              </div>

              <div className="field">
                <label htmlFor="sig-name">Nombre de la firma</label>
                <input
                  id="sig-name"
                  type="text"
                  value={name}
                  maxLength={MAX_SIGNATURE_NAME + 10}
                  placeholder="Firma formal"
                  onChange={(e) => setName(e.target.value)}
                  aria-describedby={error ? 'sig-error' : undefined}
                  aria-invalid={error ? true : undefined}
                />
              </div>

              {error && (
                <p id="sig-error" className="notice notice--error" role="alert">
                  {error}
                </p>
              )}
              <button className="btn btn--primary" type="submit" disabled={saving} aria-busy={saving}>
                {saving ? 'Guardando...' : isReplacing ? 'Guardar y reemplazar' : 'Guardar firma'}
              </button>
            </form>
            {isReplacing && (
              <button className="btn btn--outline sig-cancel" type="button" onClick={stopReplacing}>
                Cancelar
              </button>
            )}
          </section>
        )}

        <section className="panel" aria-labelledby="saved-title">
          <h2 id="saved-title">Firma actual</h2>
          {loading && <p className="loading" role="status">Cargando firma...</p>}
          {loadError && (
            <p className="notice notice--error" role="alert">
              {loadError}{' '}
              <button className="link-btn" type="button" onClick={() => void reload()}>
                Reintentar
              </button>
            </p>
          )}
          {deleteError && (
            <p className="notice notice--error" role="alert">
              {deleteError}
            </p>
          )}
          {!loading && !loadError && !signature && (
            <EmptyState icon={PenLine}>
              <strong>Todavía no tiene una firma.</strong> Dibújela o adjunte una foto.
            </EmptyState>
          )}
          {signature && (
            <div className="sig-card">
              {signature.dataUrl ? (
                <img src={signature.dataUrl} alt={`Firma llamada ${signature.name}`} className="sig-card__img" width={240} height={96} />
              ) : (
                <span className="sig-card__img sig-unavailable" style={{ width: 240, height: 96 }}>
                  Imagen no disponible
                </span>
              )}
              <div>
                <p className="sig-item__name">
                  {signature.name}
                  {signature.source && (
                    <span className={`badge badge--${signature.source}`}>
                      {signature.source === 'photo' ? 'Foto' : 'Dibujada'}
                    </span>
                  )}
                </p>
                <p className="hint">Guardada el {formatDate(signature.createdAt)}</p>
              </div>
              {confirming ? (
                <>
                  <p className="hint">Si elimina la firma, deberá crear otra antes de enviar facturas.</p>
                  <div className="sig-item__confirm">
                    <button className="btn btn--danger" type="button" onClick={() => void onDelete(signature.id)}>
                      Sí, eliminar
                    </button>
                    <button className="btn btn--outline" type="button" onClick={() => setConfirming(false)}>
                      Conservar
                    </button>
                  </div>
                </>
              ) : (
                <div className="sig-item__confirm">
                  {!isReplacing && (
                    <button className="btn btn--primary" type="button" onClick={startReplacing}>
                      Reemplazar firma
                    </button>
                  )}
                  <button
                    className="btn btn--outline"
                    type="button"
                    aria-label={`Eliminar la firma ${signature.name}`}
                    onClick={() => setConfirming(true)}
                  >
                    Eliminar
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <BiometricPanel />
    </>
  )
}
