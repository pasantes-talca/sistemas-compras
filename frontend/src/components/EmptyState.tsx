import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

interface Props {
  icon: LucideIcon
  children: ReactNode
}

export function EmptyState({ icon: Icon, children }: Props) {
  return (
    <div className="empty">
      <Icon className="empty__icon" size={28} aria-hidden="true" />
      <p>{children}</p>
    </div>
  )
}
