import { useCallback, useEffect, useRef, useState } from 'react'

/** First check after 2 s, backing off to one every 15 s; "slow" after 30 s; give up after 5 min. */
const FIRST_MS = 2000
const FACTOR = 1.5
const MAX_MS = 15_000
const SLOW_AFTER_MS = 30_000
const STOP_AFTER_MS = 300_000

export type PollPhase = 'live' | 'slow' | 'stopped'

/** Calls `refresh` while an email is pending, so the page can follow the background worker. */
export function useDeliveryPolling(pending: boolean, refresh: () => Promise<unknown>) {
  const [phase, setPhase] = useState<PollPhase>('live')
  const [run, setRun] = useState(0)
  const latest = useRef(refresh)
  useEffect(() => {
    latest.current = refresh
  })

  useEffect(() => {
    if (!pending) return
    let cancelled = false
    let timer: number
    let delay = FIRST_MS
    let elapsed = 0
    function schedule() {
      timer = window.setTimeout(async () => {
        elapsed += delay
        // A failed status check says nothing about the email: keep asking.
        await latest.current().catch(() => {})
        if (cancelled) return
        if (elapsed >= STOP_AFTER_MS) {
          setPhase('stopped')
          return
        }
        if (elapsed >= SLOW_AFTER_MS) setPhase('slow')
        delay = Math.min(delay * FACTOR, MAX_MS)
        schedule()
      }, delay)
    }
    schedule()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      // The next wait starts from scratch.
      setPhase('live')
    }
  }, [pending, run])

  /** Start the waiting budget again, e.g. after a resend. */
  const restart = useCallback(() => setRun((n) => n + 1), [])

  return { phase: pending ? phase : ('live' as const), restart }
}
