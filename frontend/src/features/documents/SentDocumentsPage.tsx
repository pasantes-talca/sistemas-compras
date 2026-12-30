import { FileText } from 'lucide-react'
import { EmptyState } from '../../components/EmptyState'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDateTime } from '../../locale'
import { listDocuments, purchaseLabel, resendDocument } from '../../services/api'
import type { SentDocument } from '../../services/api'
import { IdentityBadge } from './IdentityBadge'
import { useDeliveryPolling } from './useDeliveryPolling'
import { formatBytes } from './validation'

const DELIVERY_LABEL = { pending: 'Pendiente', sent: 'Enviada', failed: 'Con error' } as const
const DELIVERY_TONE = { pending: 'warning', sent: 'success', failed: 'error' } as const

function changeMessage(d: SentDocument): string {
  if (d.deliveryStatus === 'sent') return `El correo de ${d.fileName} se envió.`
  if (d.deliveryStatus === 'failed') return `No se pudo enviar el correo de ${d.fileName}.`
  return `Se está enviando el correo de ${d.fileName}.`
}

export function SentDocumentsPage() {
  const [docs, setDocs] = useState<SentDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryError, setRetryError] = useState<string | null>(null)
  const [retryingId, setRetryingId] = useState<string | null>(null)

  const [announcement, setAnnouncement] = useState('')
  const shown = useRef<SentDocument[]>([])
  const requested = useRef(0)
  const applied = useRef(0)

  const refresh = useCallback(async () => {
    const mine = ++requested.current
    const next = await listDocuments()
    // A slow, older response must not overwrite a newer one.
    if (mine < applied.current) return
    applied.current = mine
    const before = new Map(shown.current.map((d) => [d.id, d.deliveryStatus]))
    const changed = next.filter((d) => before.has(d.id) && before.get(d.id) !== d.deliveryStatus)
    if (changed.length > 0) setAnnouncement(changed.map(changeMessage).join(' '))
    shown.current = next
    setDocs(next)
    setError(null)
  }, [])

  // No address means the invoice was never queued (it predates email delivery).
  const pending = docs.some((d) => d.deliveryStatus === 'pending' && d.recipientEmail !== '')
  const { phase, restart } = useDeliveryPolling(pending, refresh)

  const load = useCallback(async () => {
    setError(null)
    try {
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las facturas enviadas.')
    } finally {
      setLoading(false)
    }
  }, [refresh])

  useEffect(() => {
    void load()
  }, [load])

  async function onRetry(id: string) {
    setRetryError(null)
    setRetryingId(id)
    try {
      await resendDocument(id)
      restart()
    } catch (e) {
      setRetryError(e instanceof Error ? e.message : 'No se pudo enviar el correo.')
    } finally {
      setRetryingId(null)
    }
    await load()
  }

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">Facturas</p>
        <h1>Facturas enviadas</h1>
        <p>Todas las facturas que envió, de la más reciente a la más antigua.</p>
      </header>

      {loading && <p className="loading" role="status">Cargando facturas enviadas...</p>}
      {error && (
        <p className="notice notice--error" role="alert">
          {error}{' '}
          <button className="link-btn" type="button" onClick={() => void load()}>
            Reintentar
          </button>
        </p>
      )}
      {retryError && (
        <p className="notice notice--error" role="alert">
          {retryError}
        </p>
      )}
      <p className="sr-only" role="status">
        {announcement}
      </p>
      {/* Always mounted, so the long-wait notice is announced when it appears. */}
      <div className="live-slot" role="status">
        {phase === 'slow' && (
          <p className="notice notice--info">
            El envío está tardando más de lo habitual. Las facturas pendientes están firmadas y guardadas.
          </p>
        )}
        {phase === 'stopped' && (
          <p className="notice notice--info">
            Hay correos pendientes y esta página dejó de consultar su estado. Si no cambian, consulte a un administrador.{' '}
            <button
              className="link-btn"
              type="button"
              onClick={() => {
                restart()
                void load()
              }}
            >
              Actualizar estado
            </button>
          </p>
        )}
      </div>
      {!loading && !error && docs.length === 0 && (
        <EmptyState icon={FileText}>
          <strong>Todavía no envió ninguna factura.</strong> <Link to="/documents/new">Envíe la primera</Link>.
        </EmptyState>
      )}
      {docs.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Facturas enviadas</caption>
            <thead>
              <tr>
                <th scope="col">Enviada</th>
                <th scope="col">Factura y archivo</th>
                <th scope="col">Enviada a</th>
                <th scope="col">Firma</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td data-label="Enviada">{formatDateTime(d.sentAt)}</td>
                  <td data-label="Factura y archivo">
                    {purchaseLabel(d) && <span className="table__purchase">{purchaseLabel(d)}</span>}
                    <span className="table__file">{d.fileName}</span>
                    <span className="hint">{formatBytes(d.fileSize)}</span>
                  </td>
                  <td data-label="Enviada a">{d.recipientEmail || '-'}</td>
                  <td data-label="Firma">{d.signatureName}</td>
                  <td data-label="Estado">
                    <span className={`status status--${DELIVERY_TONE[d.deliveryStatus]}`}>
                      {/* No address means no attempt was ever made (invoices from before email delivery). */}
                      {d.recipientEmail ? DELIVERY_LABEL[d.deliveryStatus] : 'Sin envío por correo'}
                    </span>
                    {d.deliveryStatus === 'pending' && d.recipientEmail && phase === 'live' && (
                      <span className="hint">Enviando el correo...</span>
                    )}
                    {d.deliveryStatus === 'failed' && (
                      <>
                        {/* deliveryError holds raw mail-library text; a retry returns a readable reason. */}
                        <span className="hint">No se pudo enviar el correo.</span>
                        <button
                          className="btn btn--outline"
                          type="button"
                          disabled={retryingId === d.id}
                          aria-busy={retryingId === d.id}
                          onClick={() => void onRetry(d.id)}
                        >
                          {retryingId === d.id ? 'Enviando...' : 'Reintentar envío'}
                        </button>
                      </>
                    )}
                    <IdentityBadge method={d.identityMethod} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
