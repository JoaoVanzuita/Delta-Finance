import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

export interface ListSectionAction {
  readonly label: string
  readonly href?: string
  readonly onClick?: () => void
}

export interface ListSectionProps {
  readonly title: string
  /** Total do grupo, à direita do cabeçalho (normalmente um `<Money />`). */
  readonly total?: ReactNode
  /** Ação textual à direita (`Ver todos`). */
  readonly action?: ListSectionAction
  /**
   * `section`: título 17 px (Gastos, Cartões). `group`: cabeçalho de data/grupo 13 px
   * com o total à direita (Extrato).
   */
  readonly variant?: 'section' | 'group'
  /** Sem bloco de superfície, para listas dentro de painéis e folhas. */
  readonly flat?: boolean
  readonly headingLevel?: 2 | 3
  /** Linhas (`ListRow`/`AttentionRow`). */
  readonly children: ReactNode
  readonly className?: string
}

/**
 * Cabeçalho de grupo com total e uma lista plana: um bloco de superfície só, linhas
 * quadradas e divisórias finas (sem card por linha nem card dentro de card).
 */
export function ListSection({
  title,
  total,
  action,
  variant = 'section',
  flat = false,
  headingLevel = 2,
  children,
  className,
}: ListSectionProps) {
  const id = useId()
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const group = variant === 'group'

  return (
    <section aria-labelledby={id} className={cn(group ? 'pb-4 pt-5' : 'pt-7', className)}>
      <div className={cn('flex items-baseline justify-between px-2', group ? 'pb-1.5' : 'pb-2.5')}>
        <Heading
          id={id}
          className={cn(
            group
              ? 'text-secondary font-semibold text-ink'
              : 'text-[1.0625rem] font-semibold text-ink',
          )}
        >
          {title}
        </Heading>
        {/* Com ação, o total acompanha o título; sem ação, vai para a direita. */}
        {total ? (
          <span
            className={cn('text-secondary text-ink-muted', action ? 'mr-auto ml-2' : 'ml-auto')}
          >
            {total}
          </span>
        ) : null}
        {action ? (
          action.href ? (
            <Link
              to={action.href}
              className="-mr-2 inline-flex min-h-11 min-w-11 items-center justify-end px-2 text-primary text-[0.875rem] hover:underline"
            >
              {action.label}
            </Link>
          ) : (
            <button
              type="button"
              onClick={action.onClick}
              className="-mr-2 inline-flex min-h-11 min-w-11 items-center justify-end px-2 text-primary text-[0.875rem] hover:underline"
            >
              {action.label}
            </button>
          )
        ) : null}
      </div>
      <ul
        className={cn(
          'divide-y divide-divider overflow-hidden',
          flat ? '' : 'rounded-card bg-surface py-1',
        )}
      >
        {children}
      </ul>
    </section>
  )
}
