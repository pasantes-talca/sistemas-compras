export const MAX_SIGNATURE_NAME = 40

/** Returns an error message, or null when the signature can be saved. */
export function validateSignatureInput(name: string, isCanvasEmpty: boolean): string | null {
  if (!name.trim()) return 'Póngale un nombre a la firma.'
  if (name.trim().length > MAX_SIGNATURE_NAME) {
    return `El nombre admite como máximo ${MAX_SIGNATURE_NAME} caracteres.`
  }
  if (isCanvasEmpty) return 'Dibuje su firma en el recuadro antes de guardar.'
  return null
}
