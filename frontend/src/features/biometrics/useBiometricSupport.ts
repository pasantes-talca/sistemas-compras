import { useEffect, useState } from 'react'

/** True only when this device has a built-in authenticator (fingerprint, face, Windows Hello). */
export async function detectBiometricSupport(): Promise<boolean> {
  const pkc = typeof window === 'undefined' ? undefined : window.PublicKeyCredential
  if (!pkc?.isUserVerifyingPlatformAuthenticatorAvailable) return false
  try {
    return await pkc.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch {
    return false
  }
}

/** `null` while detecting, then true or false. Callers render nothing biometric unless it is true. */
export function useBiometricSupport(): boolean | null {
  const [supported, setSupported] = useState<boolean | null>(null)
  useEffect(() => {
    let cancelled = false
    void detectBiometricSupport().then((v) => {
      if (!cancelled) setSupported(v)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return supported
}
