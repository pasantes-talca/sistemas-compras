import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { getAuthenticationOptions, getRegistrationOptions, verifyRegistration } from '../../services/api'
import type { BiometricDevice } from '../../services/api'

type Options = Parameters<typeof startAuthentication>[0]['optionsJSON']
type RegOptions = Parameters<typeof startRegistration>[0]['optionsJSON']

export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The user dismissed the prompt, timed out, or the passkey is not on this device. */
export class BiometricNotCompleted extends Error {
  constructor(message = 'No se completó la confirmación biométrica.') {
    super(message)
    this.name = 'BiometricNotCompleted'
  }
}

const SOFT_FAILURES = new Set(['NotAllowedError', 'AbortError', 'InvalidStateError', 'NotFoundError', 'SecurityError'])

function isSoftFailure(err: unknown): boolean {
  return err instanceof Error && SOFT_FAILURES.has(err.name)
}

/** Asks the device to confirm this exact file. Throws BiometricNotCompleted on cancel or a missing passkey. */
export async function confirmFile(file: File): Promise<unknown> {
  const fileSha256 = await sha256Hex(file)
  const optionsJSON = (await getAuthenticationOptions(fileSha256)) as Options
  try {
    return await startAuthentication({ optionsJSON })
  } catch (err) {
    if (isSoftFailure(err)) throw new BiometricNotCompleted()
    throw err
  }
}

export function defaultDeviceLabel(ua: string = navigator.userAgent): string {
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Android/i.test(ua)
      ? 'Android'
      : /iPhone|iPad|iOS/i.test(ua)
        ? 'iOS'
        : /Mac OS X|Macintosh/i.test(ua)
          ? 'Mac'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Este dispositivo'
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : ''
  return browser ? `${os} (${browser})` : os
}

export async function registerThisDevice(label: string): Promise<BiometricDevice> {
  const optionsJSON = (await getRegistrationOptions()) as RegOptions
  let credential
  try {
    credential = await startRegistration({ optionsJSON })
  } catch (err) {
    if (isSoftFailure(err)) {
      throw new BiometricNotCompleted('La configuración se canceló o no se completó. No se habilitó nada.')
    }
    throw err
  }
  return verifyRegistration(credential, label)
}
