import { LOCALE } from '../../locale'

export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const ACCEPT_ATTR = '.pdf,.jpg,.jpeg,.png,.doc,.docx'

export type FileKind = 'pdf' | 'image' | 'word'

const EXTENSIONS: Record<string, FileKind> = {
  pdf: 'pdf',
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  doc: 'word',
  docx: 'word',
}

export function getFileKind(file: Pick<File, 'name'>): FileKind | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return file.name.includes('.') ? (EXTENSIONS[ext] ?? null) : null
}

/** Returns an error message, or null when the file can be sent. */
export function validateFile(file: Pick<File, 'name' | 'size'>): string | null {
  if (!getFileKind(file)) {
    return 'No se permite este tipo de archivo. Use PDF, JPG, PNG, DOC o DOCX.'
  }
  if (file.size === 0) return 'El archivo está vacío.'
  if (file.size > MAX_FILE_BYTES) {
    return `El archivo pesa ${formatBytes(file.size)}. El límite es de 10 MB.`
  }
  return null
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`
}
