import { useState } from 'react'
import type { ComponentPropsWithRef } from 'react'
import { Eye, EyeOff } from 'lucide-react'

type Props = Omit<ComponentPropsWithRef<'input'>, 'type'>

/** Password field with a show/hide toggle. Accepts every native input prop except `type`. */
export function PasswordInput({ className, ...rest }: Props) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="password-field">
      <input {...rest} className={className} type={visible ? 'text' : 'password'} />
      <button
        className="password-field__toggle"
        type="button"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  )
}
