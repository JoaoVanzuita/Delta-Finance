import { ChevronLeft } from 'lucide-react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

export interface BackLinkProps {
  readonly to: string
  /** Destino, sem o "Voltar para": `Cartões`, `Planejar`. */
  readonly label: string
  readonly className?: string
}

/** Caminho de volta único do app: seta + destino, alvo de 44 px, sem sublinhado. */
export function BackLink({ to, label, className }: BackLinkProps) {
  return (
    <Link
      to={to}
      className={cn(
        '-ml-1 inline-flex min-h-11 items-center gap-1 rounded-control pr-2 text-copy font-medium text-primary',
        'hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
        className,
      )}
    >
      <ChevronLeft aria-hidden="true" className="size-5" />
      {label}
    </Link>
  )
}
