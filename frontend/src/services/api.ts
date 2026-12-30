/*
 * HTTP client for the Django REST backend (simplejwt bearer auth).
 * Base URL comes from VITE_API_URL and falls back to the local dev server.
 */

export interface User {
  id: string
  name: string
  email: string
  /** Sent for the signed-in account only. Gates the user management UI; the server enforces it. */
  isSuperuser?: boolean
}

/** An account as listed in user management. */
export interface ManagedUser {
  id: string
  email: string
  firstName: string
  lastName: string
  dni: string
  jobTitle: string
  isActive: boolean
  isSuperuser: boolean
  dateJoined: string
  lastLogin: string | null
}

export type ManagedUserFields = Pick<ManagedUser, 'email' | 'firstName' | 'lastName' | 'dni' | 'jobTitle'>

/** The caller's own account, including what is printed on the stamp. */
export interface Profile extends User {
  /** Digits only; '' until the user sets it. Required to sign. */
  dni: string
  /** Optional; '' when unset. */
  jobTitle: string
}

export interface Signature {
  id: string
  name: string
  dataUrl: string | null
  /** How the signature was made: drawn on the canvas or extracted from a photo. */
  source?: 'drawn' | 'photo'
  createdAt: string
}

export interface PhotoPreview {
  dataUrl: string
  width: number
  height: number
}

export type IdentityMethod = 'webauthn' | 'password'

export type DeliveryStatus = 'pending' | 'sent' | 'failed'

export interface SentDocument {
  id: string
  fileName: string
  fileType: string
  fileSize: number
  /** Mailbox of the latest email attempt (empty when there was none). */
  recipientEmail: string
  deliveryStatus: DeliveryStatus
  /** Short reason when delivery failed; never contains secrets. */
  deliveryError: string
  deliveredAt: string | null
  senderId: string
  senderName: string
  signatureName: string
  message: string
  /** Hand-typed by the sender: what was bought. Empty on documents sent before the field existed. */
  purchase: string
  /** Hand-typed by the sender: who it was bought from. Empty on documents sent before the field existed. */
  supplier: string
  sentAt: string
  sha256: string
  identityMethod: IdentityMethod | null
  /** Where the signature was stamped (normalized, top-left origin). Null on invoices sent before placement existed. */
  placement?: { mode: 'auto' | 'manual'; page: number; x: number; y: number; width: number } | null
}

export interface SendDocumentInput {
  file: File
  signatureId: string
  message: string
  purchase: string
  supplier: string
  /** Exactly one of these is required: a WebAuthn assertion bound to this file, or a password confirmation token. */
  webauthnAssertion?: unknown
  identityConfirmation?: string
  /** Form fields from `toPlacementFields` (placementMode=manual, placementX/Y/Width/Page). */
  placement?: Record<string, string>
}

export interface PlacementCaption {
  /** Top to bottom; `width` is the text width at font size 1. */
  lines: { text: string; width: number }[]
  /** Page width, in points, the metrics below are defined at. */
  refPageWidth: number
  ruleGap: number
  lineHeight: number
  /** Shrunk when the longest line is wider than the signature. */
  fontSize: number
}

export interface PlacementPreview {
  pageCount: number
  /** 1-based page the preview refers to (the last one). */
  page: number
  pageWidth: number
  pageHeight: number
  /** Caption strip height as a fraction of the page height. */
  captionHeight: number
  /** The text stamped below the signature, with the metrics to draw it as the PDF does. */
  caption?: PlacementCaption
  /** Signature PNG width / height. */
  signatureAspect: number
  previewDataUrl: string
  /** Stamp width to start from, as a fraction of the page width. */
  defaultWidth: number
}

export interface PasswordConfirmation {
  confirmationToken: string
  expiresAt: string
}

export interface BiometricDevice {
  id: number
  label: string
  createdAt: string
  lastUsedAt: string | null
}

/** "{purchase} — {supplier}", or '' when either is missing (documents sent before the fields existed). */
export function purchaseLabel(item: { purchase: string; supplier: string }): string {
  return item.purchase && item.supplier ? `${item.purchase} — ${item.supplier}` : ''
}

export const API_URL: string = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api').replace(/\/+$/, '')

// Tokens live in localStorage: acceptable for this internal app, but any XSS can read them.
// Keep third-party scripts out of the page and prefer httpOnly cookies if this goes public.
const KEYS = { access: 'sts.access', refresh: 'sts.refresh' } as const

export class ApiError extends Error {
  status: number
  errors?: unknown
  /** Stable machine-readable reason from the backend (e.g. `confirmation_expired`). Branch on this, not the message. */
  code?: string
  /** Set when the invoice was saved server-side but cannot be emailed: the saved document. */
  documentId?: string
  constructor(message: string, status: number, errors?: unknown, code?: string, documentId?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
    this.code = code
    this.documentId = documentId
  }
}

let onSessionLost: (() => void) | null = null

/** AuthContext registers here so a failed refresh clears the user and redirects to login. */
export function setSessionLostHandler(handler: (() => void) | null): void {
  onSessionLost = handler
}

function clearTokens(): void {
  localStorage.removeItem(KEYS.access)
  localStorage.removeItem(KEYS.refresh)
}

export function logout(): void {
  clearTokens()
}

export function hasSession(): boolean {
  return localStorage.getItem(KEYS.refresh) !== null
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function toError(res: Response, body: unknown): ApiError {
  const data = (body ?? {}) as { detail?: unknown; errors?: unknown; code?: unknown; documentId?: unknown }
  const message =
    typeof data.detail === 'string' && data.detail
      ? data.detail
      : `La solicitud falló (${res.status}). Inténtelo de nuevo.`
  return new ApiError(
    message,
    res.status,
    data.errors,
    typeof data.code === 'string' ? data.code : undefined,
    typeof data.documentId === 'string' ? data.documentId : undefined,
  )
}

async function rawFetch(path: string, init: RequestInit, withAuth: boolean): Promise<Response> {
  const headers = new Headers(init.headers)
  const access = localStorage.getItem(KEYS.access)
  if (withAuth && access) headers.set('Authorization', `Bearer ${access}`)
  try {
    return await fetch(`${API_URL}${path}`, { ...init, headers })
  } catch {
    throw new ApiError('No se puede conectar con el servidor. Revise su conexión e inténtelo de nuevo.', 0)
  }
}

let refreshing: Promise<boolean> | null = null

/** One refresh at a time; concurrent 401s share the same attempt. */
function refreshAccess(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refresh = localStorage.getItem(KEYS.refresh)
      if (!refresh) return false
      try {
        const res = await rawFetch(
          '/auth/token/refresh/',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh }),
          },
          false,
        )
        if (!res.ok) return false
        const body = (await parseBody(res)) as { access?: string; refresh?: string } | null
        if (!body?.access) return false
        localStorage.setItem(KEYS.access, body.access)
        if (body.refresh) localStorage.setItem(KEYS.refresh, body.refresh)
        return true
      } catch {
        return false
      }
    })().finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

async function authed(path: string, init: RequestInit = {}): Promise<Response> {
  let res = await rawFetch(path, init, true)
  if (res.status === 401) {
    if (await refreshAccess()) {
      res = await rawFetch(path, init, true)
    }
    if (res.status === 401) {
      clearTokens()
      onSessionLost?.()
      throw new ApiError('Su sesión venció. Inicie sesión de nuevo.', 401)
    }
  }
  return res
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await authed(path, init)
  const body = await parseBody(res)
  if (!res.ok) throw toError(res, body)
  return body as T
}

function jsonInit(method: string, payload: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
}

export async function login(email: string, password: string): Promise<User> {
  const res = await rawFetch('/auth/token/', jsonInit('POST', { email: email.trim(), password }), false)
  const body = await parseBody(res)
  if (res.status === 401 || res.status === 400) {
    throw new ApiError('Correo o contraseña incorrectos.', res.status)
  }
  if (!res.ok) throw toError(res, body)
  const data = body as { access: string; refresh: string; user: User }
  localStorage.setItem(KEYS.access, data.access)
  localStorage.setItem(KEYS.refresh, data.refresh)
  return data.user
}

export function getMe(): Promise<User> {
  return request<User>('/users/me/')
}

export function getProfile(): Promise<Profile> {
  return request<Profile>('/users/me/')
}

export function updateProfile(changes: { dni: string; jobTitle: string }): Promise<Profile> {
  return request<Profile>('/users/me/', jsonInit('PATCH', changes))
}

// User management (superusers only). Accounts are deactivated, never deleted.

export function listUsers(): Promise<ManagedUser[]> {
  return request<ManagedUser[]>('/admin/users/')
}

export function createUser(fields: ManagedUserFields & { password: string }): Promise<ManagedUser> {
  return request<ManagedUser>('/admin/users/', jsonInit('POST', fields))
}

export function updateUser(id: string, changes: Partial<ManagedUserFields & { isActive: boolean }>): Promise<ManagedUser> {
  return request<ManagedUser>(`/admin/users/${id}/`, jsonInit('PATCH', changes))
}

export async function setUserPassword(id: string, password: string): Promise<void> {
  await request<null>(`/admin/users/${id}/password/`, jsonInit('POST', { password }))
}

export function listSignatures(): Promise<Signature[]> {
  return request<Signature[]>('/sign-marks/')
}

/** Pass `replaceId` (the current signature) to replace it; the server rejects the save without it. */
export function createSignature(name: string, dataUrl: string, replaceId?: string): Promise<Signature> {
  return request<Signature>('/sign-marks/', jsonInit('POST', { name: name.trim(), dataUrl, replaceId }))
}

function photoForm(photo: File, sensitivity: number, name?: string): FormData {
  const form = new FormData()
  if (name !== undefined) form.append('name', name.trim())
  form.append('photo', photo)
  form.append('sensitivity', String(sensitivity))
  return form
}

/** Removes the paper background from a photo of a signature. Nothing is stored. */
export function previewPhotoSignature(photo: File, sensitivity: number, signal?: AbortSignal): Promise<PhotoPreview> {
  return request<PhotoPreview>('/sign-marks/from-photo/preview/', {
    method: 'POST',
    body: photoForm(photo, sensitivity),
    signal,
  })
}

/** The server reprocesses the photo with this sensitivity and stores the result. */
export function createSignatureFromPhoto(
  name: string,
  photo: File,
  sensitivity: number,
  replaceId?: string,
): Promise<Signature> {
  const body = photoForm(photo, sensitivity, name)
  if (replaceId) body.append('replaceId', replaceId)
  return request<Signature>('/sign-marks/from-photo/', { method: 'POST', body })
}

export async function deleteSignature(id: string): Promise<void> {
  await request<null>(`/sign-marks/${id}/`, { method: 'DELETE' })
}

export function sendDocument(input: SendDocumentInput): Promise<SentDocument> {
  const form = new FormData()
  form.append('file', input.file)
  form.append('signatureId', input.signatureId)
  form.append('message', input.message.trim())
  form.append('purchase', input.purchase.trim())
  form.append('supplier', input.supplier.trim())
  if (input.webauthnAssertion) form.append('webauthnAssertion', JSON.stringify(input.webauthnAssertion))
  if (input.identityConfirmation) form.append('identityConfirmation', input.identityConfirmation)
  for (const [key, value] of Object.entries(input.placement ?? {})) form.append(key, value)
  // No Content-Type header: the browser sets the multipart boundary.
  return request<SentDocument>('/documents/', { method: 'POST', body: form })
}

/** Renders the last page of `file` so the signature can be placed on it. Nothing is stored. */
export function getPlacementPreview(file: File, signatureId: string): Promise<PlacementPreview> {
  const form = new FormData()
  form.append('file', file)
  form.append('signatureId', signatureId)
  return request<PlacementPreview>('/documents/placement-preview/', { method: 'POST', body: form })
}

export interface Destination {
  configured: boolean
  mailbox: string
}

/** Where signed invoices are emailed (the one configured mailbox). */
export function getDestination(): Promise<Destination> {
  return request<Destination>('/documents/destination/')
}

/** Queues the stored signed PDF for the current mailbox (or returns the pending attempt). No re-signing. */
export function resendDocument(id: string): Promise<SentDocument> {
  return request<SentDocument>(`/documents/${id}/resend/`, { method: 'POST' })
}

export function getDocument(id: string): Promise<SentDocument> {
  return request<SentDocument>(`/documents/${id}/`)
}

export function listDocuments(): Promise<SentDocument[]> {
  return request<SentDocument[]>('/documents/')
}

/** Re-checks the user's password for one specific file (SHA-256 hex). The token is single use. */
export function confirmPassword(password: string, fileSha256: string): Promise<PasswordConfirmation> {
  return request<PasswordConfirmation>('/identity/confirm-password/', jsonInit('POST', { password, fileSha256 }))
}

// Biometric confirmation (WebAuthn). Paths avoid ad-block keywords.

export function listBiometricDevices(): Promise<BiometricDevice[]> {
  return request<BiometricDevice[]>('/webauthn/credentials/')
}

export function getRegistrationOptions(): Promise<unknown> {
  return request<unknown>('/webauthn/register/options/', jsonInit('POST', {}))
}

export function verifyRegistration(credential: unknown, label: string): Promise<BiometricDevice> {
  return request<BiometricDevice>('/webauthn/register/verify/', jsonInit('POST', { credential, label }))
}

export async function removeBiometricDevice(id: number): Promise<void> {
  await request<null>(`/webauthn/credentials/${id}/`, { method: 'DELETE' })
}

export function getAuthenticationOptions(fileSha256: string): Promise<unknown> {
  return request<unknown>('/webauthn/authenticate/options/', jsonInit('POST', { fileSha256 }))
}
