import type { IdentityMethod } from '../../services/api'

const LABEL: Record<IdentityMethod, { text: string; title: string }> = {
  webauthn: { text: 'Biométrica', title: 'Identidad confirmada con huella o rostro' },
  password: { text: 'Contraseña', title: 'Identidad confirmada al volver a ingresar la contraseña' },
}

/** Shows how the sender proved their identity. Documents sent before confirmation existed show nothing. */
export function IdentityBadge({ method }: { method: IdentityMethod | null }) {
  if (!method) return null
  const { text, title } = LABEL[method]
  return (
    <span className="status status--verified" title={title}>
      {text}
    </span>
  )
}
