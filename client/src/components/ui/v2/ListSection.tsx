import { Plus } from 'lucide-react'
import { Children, useId, type ReactNode } from 'react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

export interface ListSectionAction {
  readonly label: string
  readonly href?: string
  readonly onClick?: () => void
  /** Alternador: anuncia `aria-pressed` no botão. */
  readonly pressed?: boolean
}

export interface ListSectionProps {
  /** Sem título, a lista é anunciada por `label`. */
  readonly title?: string
  /** Nome acessível da lista quando não há título visível. */
  readonly label?: string
  /** Total do grupo, à direita do cabeçalho (normalmente um `<Money />`). */
  readonly total?: ReactNode
  /** Linha de apoio sob o título (ex.: `1 de 3 pagas`). */
  readonly subtitle?: ReactNode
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
  /** Rodapé padrão: `add` é a única forma de adicionar; `secondary` fica à direita. */
  readonly footer?: { readonly add: ListSectionAction; readonly secondary?: ListSectionAction }
  /** Linha mostrada quando não há filhos. */
  readonly empty?: string
  /** Substitui a lista (carregando ou erro). */
  readonly status?: ReactNode
  /** Âncora da seção (`#metas`). */
  readonly id?: string
  /** Linhas (`ListRow`/`AttentionRow`). */
  readonly children?: ReactNode
  readonly className?: string
}

/**
 * Cabeçalho de grupo com total e uma lista plana: um bloco de superfície só, linhas
 * quadradas e divisórias finas (sem card por linha nem card dentro de card).
 */
export function ListSection({
  title,
  label,
  total,
  subtitle,
  action,
  variant = 'section',
  flat = false,
  headingLevel = 2,
  footer,
  empty,
  status,
  id: anchor,
  children,
  className,
}: ListSectionProps) {
  const id = useId()
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const group = variant === 'group'

  return (
    <section
      id={anchor}
      aria-labelledby={title ? id : undefined}
      className={cn(group ? 'pb-4 pt-5' : 'pt-7', anchor && 'scroll-mt-4', className)}
    >
      {title ? (
        <div
          className={cn(
            'flex items-baseline justify-between px-2',
            group ? 'pb-1.5' : subtitle ? 'pb-0.5' : 'pb-2.5',
          )}
        >
          <Heading
            id={id}
            className={cn(
              group
                ? 'text-secondary font-semibold text-ink'
                : 'text-section-title font-semibold text-ink',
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
                className="-mr-2 inline-flex min-h-11 min-w-11 items-center justify-end px-2 text-primary text-compact hover:underline"
              >
                {action.label}
              </Link>
            ) : (
              <button
                type="button"
                onClick={action.onClick}
                className="-mr-2 inline-flex min-h-11 min-w-11 items-center justify-end px-2 text-primary text-compact hover:underline"
              >
                {action.label}
              </button>
            )
          ) : null}
        </div>
      ) : null}
      {subtitle ? (
        <p className="numeric px-2 pb-2.5 text-secondary text-ink-muted">{subtitle}</p>
      ) : null}
      {status ?? (
        <ul
          aria-label={title ? undefined : label}
          aria-labelledby={title ? id : undefined}
          className={cn(
            'divide-y divide-divider overflow-hidden',
            flat ? '' : 'rounded-card bg-surface py-1',
          )}
        >
          {children}
          {empty && Children.count(children) === 0 ? (
            <li className="px-4 py-3 text-copy text-ink-muted">{empty}</li>
          ) : null}
          {footer ? (
            <li className="flex items-center justify-between gap-3 px-4 py-1">
              <ActionButton
                action={footer.add}
                className="min-h-11 gap-2 text-copy text-primary"
                icon={<Plus aria-hidden="true" className="size-4" />}
              />
              {footer.secondary ? (
                <ActionButton
                  action={footer.secondary}
                  className="min-h-11 text-secondary text-primary hover:underline"
                />
              ) : null}
            </li>
          ) : null}
        </ul>
      )}
    </section>
  )
}

function ActionButton({
  action,
  className,
  icon,
}: {
  readonly action: ListSectionAction
  readonly className: string
  readonly icon?: ReactNode
}) {
  const classes = cn(
    'flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
    className,
  )
  return action.href ? (
    <Link to={action.href} className={classes}>
      {icon}
      {action.label}
    </Link>
  ) : (
    <button
      type="button"
      onClick={action.onClick}
      aria-pressed={action.pressed}
      className={classes}
    >
      {icon}
      {action.label}
    </button>
  )
}
