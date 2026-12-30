import { useCallback, useEffect, useState } from 'react'
import { listBiometricDevices } from '../../services/api'
import type { BiometricDevice } from '../../services/api'

export function useBiometricDevices(enabled: boolean) {
  const [devices, setDevices] = useState<BiometricDevice[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setError(null)
    try {
      setDevices(await listBiometricDevices())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar sus dispositivos.')
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    if (enabled) void reload()
  }, [enabled, reload])

  // Derived, so the very first render after `enabled` flips already reports loading.
  return { devices, loading: enabled && !loaded, error, reload }
}
