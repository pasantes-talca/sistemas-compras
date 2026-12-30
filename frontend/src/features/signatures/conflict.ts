import { ApiError } from '../../services/api'

const CONFLICT_MESSAGES: Record<string, string> = {
  signature_exists: 'Ya tiene una firma guardada. Revísela y vuelva a guardar para reemplazarla.',
  signature_changed: 'La firma cambió en otra sesión. Revísela e inténtelo de nuevo.',
}

/** The message for a save the server refused because the current signature is not the expected one. */
export function signatureConflictMessage(error: unknown): string | null {
  return error instanceof ApiError && error.code ? (CONFLICT_MESSAGES[error.code] ?? null) : null
}
