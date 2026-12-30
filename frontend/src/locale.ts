export const LOCALE = 'es-AR'
/** Same zone the server prints on the signature stamp. Stored values stay in UTC. */
export const TIME_ZONE = 'America/Argentina/Buenos_Aires'

const DATE: Intl.DateTimeFormatOptions = { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' }

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(LOCALE, DATE)
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(LOCALE, { ...DATE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
}
