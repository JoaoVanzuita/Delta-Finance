import { Children, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

export interface AttentionRowProps {
  /** Ícone Lucide (16 px) no círculo âmbar. */
  readonly icon: ReactNode
  /** Frase curta (`Fatura Alfa vence em 3 dias`). */
  readonly children: ReactNode
  /** Valor à direita (normalmente um `<Money bare />`). */
  readonly value?: ReactNode
  readonly onClick?: () => void
  readonly href?: string
  readonly className?: string
}

/** Uma linha de "Precisa de você": ícone âmbar, frase curta, ação por toque. */
export function AttentionRow({
  icon,
  children,
  value,
  onClick,
  href,
  className,
}: AttentionRowProps) {
  const base = cn(
    'flex min-h-11 w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus',
    className,
  )
  const content = (
    <>
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-attention-soft text-attention [&>svg]:size-4"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-copy text-ink">{children}</span>
      {value ? <span className="shrink-0 text-copy font-semibold">{value}</span> : null}
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-faint" />
    </>
  )
  return (
    <li className="list-none">
      {href ? (
        <Link to={href} className={base}>
          {content}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={base}>
          {content}
        </button>
      )}
    </li>
  )
}

/** Bloco de superfície com as linhas de atenção; renderiza nada quando vazio (silêncio). */
export function AttentionList({
  label,
  children,
  className,
}: {
  readonly label: string
  readonly children: ReactNode
  readonly className?: string
}) {
  if (Children.toArray(children).length === 0) return null
  return (
    <section aria-label={label} className={cn('mx-4 mt-4', className)}>
      <ul className="divide-y divide-divider overflow-hidden rounded-card bg-surface">
        {children}
      </ul>
    </section>
  )
}
