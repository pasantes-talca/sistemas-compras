import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, getDocument, purchaseLabel, resendDocument } from '../../services/api'
import type { SentDocument } from '../../services/api'
import { useDeliveryPolling } from './useDeliveryPolling'

interface Props {
  doc: SentDocument
  /** Receives newer states of the same document. */
  onUpdate: (doc: SentDocument) => void
  onAnother: () => void
  mailboxMissing: string
}

const TITLE = {
  pending: 'Factura firmada',
  sent: 'Factura enviada',
  failed: 'Factura firmada, correo sin enviar',
} as const

/** What happened to an invoice just signed: its email is sent in the background. */
export function DeliveryResult({ doc, onUpdate, onAnother, mailboxMissing }: Props) {
  const [retrying, setRetrying] = useState(false)
  const [retryError, setRetryError] = useState<string | null>(null)
  const status = doc.deliveryStatus
  const refresh = () => getDocument(doc.id).then(onUpdate)
  const { phase, restart } = useDeliveryPolling(status === 'pending', refresh)
  const mailbox = doc.recipientEmail ? `al buzón de facturas (${doc.recipientEmail})` : 'al buzón de facturas'

  async function onRetry() {
    setRetryError(null)
    setRetrying(true)
    try {
      onUpdate(await resendDocument(doc.id))
      restart()
    } catch (err) {
      setRetryError(
        err instanceof ApiError && err.code === 'mailbox_not_configured'
          ? mailboxMissing
          : err instanceof Error
            ? err.message
            : 'No se pudo enviar el correo.',
      )
    } finally {
      setRetrying(false)
    }
  }

  let announcement = 'El correo se envió.'
  let tone = 'status status--success'
  if (status === 'failed') {
    announcement = 'No se pudo enviar el correo.'
    tone = 'notice notice--error'
  } else if (status === 'pending') {
    announcement = 'Enviando el correo...'
    tone = 'loading'
    if (phase === 'slow') {
      announcement =
        'El envío está tardando más de lo habitual. La factura está firmada y guardada; puede consultar su estado en Facturas enviadas.'
      tone = 'notice notice--info'
    } else if (phase === 'stopped') {
      announcement =
        'El correo sigue pendiente y esta página dejó de consultar su estado. Si no cambia, consulte a un administrador.'
      tone = 'notice notice--info'
    }
  }

  return (
    <section className={`panel panel--done${status === 'sent' ? '' : ' panel--unsent'}`} aria-labelledby="done-title">
      <h1 id="done-title">{TITLE[status]}</h1>
      <p>
        <strong>{doc.fileName}</strong> se firmó con «{doc.signatureName}»
        {status === 'sent' && ` y se envió ${mailbox}. El PDF firmado va como archivo adjunto.`}
        {status === 'pending' && `. Se enviará ${mailbox} con el PDF firmado como archivo adjunto.`}
        {status === 'failed' && ' y está guardada. No necesita firmarla de nuevo.'}
      </p>
      {purchaseLabel(doc) && (
        <p>
          <strong>{purchaseLabel(doc)}</strong>
        </p>
      )}
      {doc.identityMethod && (
        <p className="status status--success">
          Identidad confirmada con {doc.identityMethod === 'webauthn' ? 'huella o rostro' : 'contraseña'}
        </p>
      )}
      {/* Always mounted, so a change of text is announced. */}
      <p className={tone} role="status">
        {announcement}
      </p>
      {status === 'failed' && retryError && (
        <p className="notice notice--error" role="alert">
          {retryError}
        </p>
      )}
      <div className="row">
        {status === 'failed' && (
          <button className="btn btn--primary" type="button" disabled={retrying} aria-busy={retrying} onClick={() => void onRetry()}>
            {retrying ? 'Enviando...' : 'Reintentar envío'}
          </button>
        )}
        {status === 'pending' && phase === 'stopped' && (
          <button
            className="btn btn--primary"
            type="button"
            onClick={() => {
              restart()
              void refresh().catch(() => {})
            }}
          >
            Actualizar estado
          </button>
        )}
        <button
          className={status === 'sent' ? 'btn btn--primary' : 'btn btn--outline'}
          type="button"
          onClick={onAnother}
        >
          Enviar otra factura
        </button>
        <Link className="btn btn--outline" to="/documents">
          Ver facturas enviadas
        </Link>
      </div>
    </section>
  )
}
