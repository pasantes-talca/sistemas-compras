import { FileSearch, PenLine } from 'lucide-react'
import { EmptyState } from '../../components/EmptyState'
import { useEffect, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ApiError,
  getDestination,
  getPlacementPreview,
  getProfile,
  sendDocument,
} from '../../services/api'
import type { Destination, PlacementPreview, SentDocument } from '../../services/api'
import { useSignatures } from '../signatures/useSignatures'
import { PlacementPicker } from './PlacementPicker'
import { clampBox, toPlacementFields } from './placement'
import type { Box } from './placement'
import { DeliveryResult } from './DeliveryResult'
import { IdentityStep } from './IdentityStep'
import type { Confirmation } from './IdentityStep'
import { ACCEPT_ATTR, formatBytes, getFileKind, validateFile } from './validation'

/** The backend expires a confirmation after 300 s; stay under it. */
const CONFIRMATION_MAX_AGE_MS = 270_000
const EXPIRED_MESSAGE = 'La confirmación venció. Confirme de nuevo.'
const REJECTED_MESSAGE = 'No se aceptó su confirmación. Confirme de nuevo.'
const REJECTION_CODES = new Set(['confirmation_expired', 'confirmation_invalid', 'file_mismatch', 'identity_required'])
const MAILBOX_MISSING = 'El envío de facturas todavía no está disponible: el buzón de facturas no está configurado. Consulte a un administrador.'
const FIELD_MAX = 120
const PURCHASE_REQUIRED = 'Ingrese lo que se compró.'
const PURCHASE_TOO_LONG = `El campo «Qué se compró» admite como máximo ${FIELD_MAX} caracteres.`
const SUPPLIER_REQUIRED = 'Ingrese el proveedor.'
const SUPPLIER_TOO_LONG = `El proveedor admite como máximo ${FIELD_MAX} caracteres.`
const PLACEMENT_REQUIRED = 'Ubique la firma en la página antes de enviar.'
const PREVIEW_REQUIRED = 'La vista previa debe cargarse antes de enviar.'
const IMAGE_UNAVAILABLE = 'No se puede mostrar la imagen de su firma. Reemplácela para continuar.'

interface FormErrors {
  file?: string
  signature?: string
  purchase?: string
  supplier?: string
  placement?: string
  submit?: string
}

/** A preview, or the reason it failed, for one file and signature. */
interface PreviewResult {
  file: File
  signatureId: string
  data?: PlacementPreview
  error?: string
}

export function NewDocumentPage() {
  const { signature: active, loading: sigLoading, error: sigError, reload } = useSignatures()
  const [destination, setDestination] = useState<Destination | null>(null)
  const [missingDni, setMissingDni] = useState(false)

  const [file, setFile] = useState<File | null>(null)
  // Set when the server reported that the signature on screen is no longer the current one.
  const [signatureChanged, setSignatureChanged] = useState(false)
  const [message, setMessage] = useState('')
  const [purchase, setPurchase] = useState('')
  const [supplier, setSupplier] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<SentDocument | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [identityNotice, setIdentityNotice] = useState<string | null>(null)
  const [identityReset, setIdentityReset] = useState(0)
  const unlocked = confirmation !== null

  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null)
  const [previewAttempt, setPreviewAttempt] = useState(0)
  // Only ever set by the user, and only valid for the file and page it was chosen on.
  const [placed, setPlaced] = useState<{ file: File; page: number; box: Box } | null>(null)

  useEffect(() => {
    // Informational only: a failed lookup falls back to generic text and sending still works.
    getDestination()
      .then(setDestination)
      .catch(() => setDestination(null))
  }, [])

  useEffect(() => {
    // Only an early warning: the server refuses to sign without a DNI.
    getProfile()
      .then((profile) => setMissingDni(profile.dni === ''))
      .catch(() => {})
  }, [])

  const kind = file ? getFileKind(file) : null
  const signature = unlocked && active?.dataUrl ? active : null
  const signatureId = signature?.id ?? ''

  const signatureReady = signature !== null
  useEffect(() => {
    setPreviewResult(null)
    if (!file || !signatureReady) return
    let cancelled = false
    getPlacementPreview(file, signatureId)
      .then((data) => {
        if (!cancelled) setPreviewResult({ file, signatureId, data })
      })
      .catch((e) => {
        if (cancelled) return
        const error = e instanceof Error ? e.message : 'No se pudo generar la vista previa.'
        setPreviewResult({ file, signatureId, error })
        if (e instanceof ApiError && e.code === 'signature_unavailable') {
          setSignatureChanged(true)
          setPlaced(null)
          void reload()
        }
      })
    return () => {
      cancelled = true
    }
  }, [file, signatureReady, signatureId, previewAttempt, reload])

  const current =
    signature && previewResult?.file === file && previewResult.signatureId === signature.id ? previewResult : null
  const preview = current?.data ?? null
  const previewError = current?.error ?? null
  const previewBusy = file !== null && signature !== null && current === null
  // Re-clamped on every render: another signature has another shape.
  const box =
    preview && placed && placed.file === file && placed.page === preview.page
      ? clampBox(placed.box, {
          aspect: preview.signatureAspect,
          pageWidth: preview.pageWidth,
          pageHeight: preview.pageHeight,
          captionHeight: preview.captionHeight,
        })
      : null
  // The preview may have loaded since the submit that raised the error.
  const placementError = errors.placement && (preview ? PLACEMENT_REQUIRED : PREVIEW_REQUIRED)

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null
    if (!picked) return
    resetIdentity()
    const problem = validateFile(picked)
    if (problem) {
      setFile(null)
      setErrors((prev) => ({ ...prev, file: problem }))
      e.target.value = ''
      return
    }
    setFile(picked)
    setErrors((prev) => ({ ...prev, file: undefined }))
  }

  function resetIdentity(notice: string | null = null) {
    setConfirmation(null)
    setIdentityNotice(notice)
    setIdentityReset((n) => n + 1)
  }

  async function deliver(placement: Record<string, string>) {
    setSending(true)
    setErrors({})
    try {
      const doc = await sendDocument({
        file: file!,
        signatureId,
        message,
        purchase,
        supplier,
        webauthnAssertion: confirmation?.method === 'webauthn' ? confirmation.assertion : undefined,
        identityConfirmation: confirmation?.method === 'password' ? confirmation.token : undefined,
        placement,
      })
      setSent(doc)
      setMissingDni(false)
      setFile(null)
      setPlaced(null)
      setSignatureChanged(false)
      setMessage('')
      setPurchase('')
      setSupplier('')
      resetIdentity()
    } catch (err) {
      if (err instanceof ApiError && err.code && REJECTION_CODES.has(err.code)) {
        resetIdentity(err.code === 'confirmation_expired' ? EXPIRED_MESSAGE : REJECTED_MESSAGE)
      } else if (err instanceof ApiError && err.code === 'signature_unavailable') {
        // Nothing was signed and the confirmation is still unused: keep it, and ask for a new placement.
        setSignatureChanged(true)
        setPlaced(null)
        await reload()
      } else if (err instanceof ApiError && err.code === 'mailbox_not_configured') {
        setErrors({ submit: MAILBOX_MISSING })
      } else if (err instanceof ApiError && err.code === 'profile_incomplete') {
        // Rejected before the confirmation was used: keep it.
        setMissingDni(true)
        setErrors({ submit: err.message })
      } else if (err instanceof ApiError && err.code === 'purchase_required') {
        setErrors({ purchase: PURCHASE_REQUIRED })
      } else if (err instanceof ApiError && err.code === 'purchase_too_long') {
        setErrors({ purchase: PURCHASE_TOO_LONG })
      } else if (err instanceof ApiError && err.code === 'supplier_required') {
        setErrors({ supplier: SUPPLIER_REQUIRED })
      } else if (err instanceof ApiError && err.code === 'supplier_too_long') {
        setErrors({ supplier: SUPPLIER_TOO_LONG })
      } else {
        setErrors({ submit: err instanceof Error ? err.message : 'No se pudo enviar la factura.' })
      }
    } finally {
      setSending(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const next: FormErrors = {}
    if (!file) next.file = 'Elija el archivo de la factura que desea enviar.'
    else {
      const problem = validateFile(file)
      if (problem) next.file = problem
    }
    if (confirmation && Date.now() - confirmation.at > CONFIRMATION_MAX_AGE_MS) {
      resetIdentity(EXPIRED_MESSAGE)
      return
    }
    if (!signatureId) {
      next.signature = !unlocked
        ? 'Confirme su identidad antes de enviar.'
        : active
          ? IMAGE_UNAVAILABLE
          : 'Cree su firma antes de enviar.'
    }
    if (!purchase.trim()) next.purchase = PURCHASE_REQUIRED
    if (!supplier.trim()) next.supplier = SUPPLIER_REQUIRED
    const placement = preview && box ? toPlacementFields(box, preview.page) : null
    if (signature && !placement) next.placement = preview ? PLACEMENT_REQUIRED : PREVIEW_REQUIRED
    setErrors(next)
    if (next.file || next.signature || next.purchase || next.supplier || !placement) return
    void deliver(placement)
  }

  if (sent) {
    return (
      <DeliveryResult
        doc={sent}
        // A late status check must not bring back a result the user already left.
        onUpdate={(doc) => setSent((current) => (current?.id === doc.id ? doc : current))}
        onAnother={() => setSent(null)}
        mailboxMissing={MAILBOX_MISSING}
      />
    )
  }

  const noSignature = !sigLoading && !sigError && !active

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">Facturas</p>
        <h1>Nueva factura</h1>
        <p>Adjunte el archivo, confirme su identidad y ubique su firma. Máximo 10 MB.</p>
      </header>

      {missingDni && (
        <p className="notice notice--info" role="status">
          Para firmar facturas necesita cargar su DNI. <Link to="/profile">Completar mi perfil</Link>
        </p>
      )}

      <form className="compose" onSubmit={onSubmit} noValidate>
        <div className="compose__fields">
          <fieldset className="step">
            <legend>1. Archivo de la factura</legend>
            <label className="drop" htmlFor="file">
              <span className="drop__title">{file ? file.name : 'Elegir un archivo'}</span>
              <span className="hint">
                {file
                  ? `${formatBytes(file.size)}, ${kind === 'word' ? 'Documento de Word' : kind === 'pdf' ? 'PDF' : 'Imagen'}`
                  : 'PDF, JPG, PNG, DOC o DOCX'}
              </span>
            </label>
            <input
              id="file"
              className="visually-hidden-input"
              type="file"
              accept={ACCEPT_ATTR}
              onChange={onFile}
              aria-describedby={errors.file ? 'file-error' : undefined}
            />
            {errors.file && (
              <p id="file-error" className="field-error" role="alert">
                {errors.file}
              </p>
            )}
          </fieldset>

          <IdentityStep
            file={file}
            confirmed={unlocked}
            resetKey={identityReset}
            notice={identityNotice}
            onConfirmed={(c) => {
              setIdentityNotice(null)
              setConfirmation(c)
              setErrors((prev) => ({ ...prev, signature: undefined }))
            }}
          />

          <fieldset className="step" disabled={!unlocked} aria-disabled={!unlocked}>
            <legend>3. Firma</legend>
            {signatureChanged && (
              <p className="notice notice--info" role="alert">
                Su firma cambió. Revise la vista previa y vuelva a ubicarla antes de enviar.
              </p>
            )}
            {!unlocked && (
              <p className="hint" aria-live="polite">
                Confirme su identidad para desbloquear la firma.
              </p>
            )}
            {sigLoading && <p className="loading" role="status">Cargando firma...</p>}
            {sigError && (
              <p className="notice notice--error" role="alert">
                {sigError}{' '}
                <button className="link-btn" type="button" onClick={() => void reload()}>
                  Reintentar
                </button>
              </p>
            )}
            {noSignature && (
              <EmptyState icon={PenLine}>
                <strong>Todavía no tiene una firma.</strong> Créela primero y vuelva a esta página.{' '}
                <Link to="/signatures">Crear firma</Link>
              </EmptyState>
            )}
            {active && (
              <>
                <div className="sig-current">
                  {active.dataUrl ? (
                    <img src={active.dataUrl} alt="" width={120} height={48} />
                  ) : (
                    <span className="sig-unavailable" style={{ width: 120, height: 48 }}>
                      Imagen no disponible
                    </span>
                  )}
                  <span>{active.name}</span>
                </div>
                {!active.dataUrl && <p className="notice notice--error">{IMAGE_UNAVAILABLE}</p>}
                <Link to="/signatures">Cambiar firma</Link>
              </>
            )}
            {errors.signature && (
              <p className="field-error" role="alert">
                {errors.signature}
              </p>
            )}
          </fieldset>

          <fieldset className="step">
            <legend>4. Datos de la factura</legend>
            <p className="hint" aria-live="polite">
              {destination && !destination.configured
                ? MAILBOX_MISSING
                : destination?.mailbox
                  ? `Se enviará por correo al buzón de facturas (${destination.mailbox}), con copia a usted.`
                  : 'Se enviará por correo al buzón de facturas, con copia a usted.'}
            </p>
            <div className="field">
              <label htmlFor="purchase">
                Qué se compró <span className="hint">(obligatorio)</span>
              </label>
              <input
                id="purchase"
                type="text"
                maxLength={FIELD_MAX}
                placeholder="Válvulas de acero inoxidable"
                value={purchase}
                aria-required="true"
                aria-invalid={errors.purchase ? true : undefined}
                aria-describedby={errors.purchase ? 'purchase-error' : undefined}
                onChange={(e) => {
                  setPurchase(e.target.value)
                  setErrors((p) => ({ ...p, purchase: undefined }))
                }}
              />
              {errors.purchase && (
                <p id="purchase-error" className="field-error" role="alert">
                  {errors.purchase}
                </p>
              )}
            </div>
            <div className="field">
              <label htmlFor="supplier">
                Proveedor <span className="hint">(obligatorio)</span>
              </label>
              <input
                id="supplier"
                type="text"
                maxLength={FIELD_MAX}
                placeholder="Aceros Cuyo"
                value={supplier}
                aria-required="true"
                aria-invalid={errors.supplier ? true : undefined}
                aria-describedby={errors.supplier ? 'supplier-error' : undefined}
                onChange={(e) => {
                  setSupplier(e.target.value)
                  setErrors((p) => ({ ...p, supplier: undefined }))
                }}
              />
              {errors.supplier && (
                <p id="supplier-error" className="field-error" role="alert">
                  {errors.supplier}
                </p>
              )}
            </div>
            <div className="field">
              <label htmlFor="message">
                Mensaje <span className="hint">(opcional)</span>
              </label>
              <textarea
                id="message"
                rows={3}
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
          </fieldset>

          {errors.submit && (
            <p className="notice notice--error" role="alert">
              {errors.submit}
            </p>
          )}
          {signature && !box && placementError && (
            <p className="field-error" role="alert">
              {placementError}
            </p>
          )}
          {signature && !box && (
            <p id="placement-hint" className="hint">
              Ubique la firma en la página para enviar la factura.
            </p>
          )}
          <button
            aria-describedby={signature && !box ? 'placement-hint' : undefined}
            className="btn btn--primary" type="submit" disabled={sending} aria-busy={sending}>
            {sending ? 'Enviando...' : 'Firmar y enviar factura'}
          </button>
        </div>

        <section className="preview" aria-labelledby="preview-title" aria-live="polite">
          <h2 id="preview-title">Vista previa con firma</h2>
          {!file && <EmptyState icon={FileSearch}>Elija un archivo para ver la última página y ubicar su firma.</EmptyState>}
          {file && !unlocked && !noSignature && (
            <EmptyState icon={FileSearch}>Confirme su identidad y luego ubique la firma en la última página.</EmptyState>
          )}
          {previewBusy && <p role="status">Generando vista previa...</p>}
          {previewError && (
            <>
              <p className="notice notice--error" role="alert">
                {previewError}
              </p>
              <button className="btn btn--outline" type="button" onClick={() => setPreviewAttempt((n) => n + 1)}>
                Reintentar vista previa
              </button>
            </>
          )}
          {preview && file && signature?.dataUrl && (
            <PlacementPicker
              preview={preview}
              signatureDataUrl={signature.dataUrl}
              box={box}
              onBoxChange={(next) => {
                setSignatureChanged(false)
                setPlaced({ file, page: preview.page, box: next })
              }}
            />
          )}
        </section>
      </form>
    </>
  )
}
