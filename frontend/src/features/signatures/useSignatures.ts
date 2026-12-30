import { useCallback, useEffect, useState } from 'react'
import { listSignatures } from '../../services/api'
import type { Signature } from '../../services/api'

export function useSignatures() {
  const [signatures, setSignatures] = useState<Signature[]>([])
  const [loading, setLoading] = useState(true)
  // True once any load succeeded: until then it is unknown whether the user has a signature.
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setError(null)
    try {
      setSignatures(await listSignatures())
      setLoaded(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la firma.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  /** The user's signature. The server keeps at most one active per user. */
  const signature = signatures[0] ?? null

  return { signature, loading, loaded, error, reload }
}
