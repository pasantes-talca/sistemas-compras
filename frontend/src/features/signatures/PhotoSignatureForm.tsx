import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { createSignatureFromPhoto, previewPhotoSignature } from '../../services/api'
import type { PhotoPreview } from '../../services/api'
import { MAX_SIGNATURE_NAME } from './validation'
import { signatureConflictMessage } from './conflict'
import { PhotoGuide } from './SignatureGuides'

const DEFAULT_SENSITIVITY = 50
const PREVIEW_DEBOUNCE_MS = 400

interface Props {
  onSaved: (name: string) => void | Promise<void>
  /** The signature being replaced, if the user already has one. */
  replaceId?: string
  initialName?: string
  /** The server refused the save because the current signature is not `replaceId`. */
  onConflict: () => Promise<void>
}

export function PhotoSignatureForm({ onSaved, replaceId, initialName = '', onConflict }: Props) {
  const [photo, setPhoto] = useState<File | null>(null)
  const [sensitivity, setSensitivity] = useState(DEFAULT_SENSITIVITY)
  const [name, setName] = useState(initialName)
  const [preview, setPreview] = useState<PhotoPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      abort.current?.abort()
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  function runPreview(file: File, value: number, delay: number) {
    if (timer.current) clearTimeout(timer.current)
    abort.current?.abort()
    const controller = new AbortController()
    abort.current = controller
    setBusy(true)
    timer.current = setTimeout(async () => {
      try {
        const result = await previewPhotoSignature(file, value, controller.signal)
        if (controller.signal.aborted) return
        setPreview(result)
        setError(null)
      } catch (err) {
        if (controller.signal.aborted) return
        setPreview(null)
        setError(err instanceof Error ? err.message : 'No se pudo procesar la foto.')
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
    }, delay)
  }

  function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setPhoto(file)
    setPreview(null)
    setError(null)
    runPreview(file, sensitivity, 0)
  }

  function onSensitivity(e: ChangeEvent<HTMLInputElement>) {
    const value = Number(e.target.value)
    setSensitivity(value)
    if (photo) runPreview(photo, value, PREVIEW_DEBOUNCE_MS)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!photo) return setError('Primero elija una foto de su firma.')
    if (!name.trim()) return setError('Póngale un nombre a la firma.')
    if (name.trim().length > MAX_SIGNATURE_NAME) return setError(`El nombre admite como máximo ${MAX_SIGNATURE_NAME} caracteres.`)
    setError(null)
    setSaving(true)
    try {
      await createSignatureFromPhoto(name, photo, sensitivity, replaceId)
      const saved = name.trim()
      setName('')
      setPhoto(null)
      setPreview(null)
      await onSaved(saved)
    } catch (err) {
      const conflict = signatureConflictMessage(err)
      if (conflict) await onConflict()
      setError(conflict ?? (err instanceof Error ? err.message : 'No se pudo guardar la firma.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <PhotoGuide />
      <div className="field">
        <label htmlFor="photo-file">Foto de su firma</label>
        <input
          id="photo-file"
          key={photo ? 'chosen' : 'empty'}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={onPhoto}
          aria-describedby="photo-guide photo-hint"
        />
        <p id="photo-hint" className="hint">
          JPG, PNG o WEBP, hasta 10 MB. No se admiten fotos HEIC.
        </p>
      </div>

      <div className="field">
        <label htmlFor="photo-sensitivity">Sensibilidad</label>
        <input
          id="photo-sensitivity"
          type="range"
          min={0}
          max={100}
          step={1}
          value={sensitivity}
          onChange={onSensitivity}
          disabled={!photo}
          aria-valuetext={`${sensitivity} de 100`}
          aria-describedby="photo-sensitivity-hint"
        />
        <p id="photo-sensitivity-hint" className="hint">
          Súbala si los trazos se ven débiles o cortados. Bájela si aparecen manchas, sombras o la textura del papel.
        </p>
      </div>

      <div className="photo-preview" aria-busy={busy}>
        {preview ? (
          <img src={preview.dataUrl} alt="Vista previa de la firma" width={preview.width} height={preview.height} />
        ) : (
          <p className="hint">{busy ? 'Procesando foto...' : 'La firma sin fondo aparecerá aquí. Se guarda tal como se ve.'}</p>
        )}
      </div>

      <div className="field">
        <label htmlFor="photo-name">Nombre de la firma</label>
        <input
          id="photo-name"
          type="text"
          value={name}
          maxLength={MAX_SIGNATURE_NAME + 10}
          placeholder="Firma formal"
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      {error && (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn--primary" type="submit" disabled={saving} aria-busy={saving}>
        {saving ? 'Guardando...' : replaceId ? 'Guardar y reemplazar' : 'Guardar firma desde la foto'}
      </button>
    </form>
  )
}
