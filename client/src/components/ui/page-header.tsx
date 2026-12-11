import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { BackLink } from './v2/BackLink'

export interface PageHeaderProps {
  readonly title: string
  /** Caminho de volta padrão, acima do título. */
  readonly back?: { readonly to: string; readonly label: string }
  readonly actions?: ReactNode
}

/** Cabeçalho de página autenticada: um único `h1` e no máximo uma ação principal. */
export function PageHeader({ title, back, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {back ? <BackLink to={back.to} label={back.label} className="mb-1" /> : null}
        <h1 className="text-title font-semibold text-ink">{title}</h1>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

export interface SectionHeaderProps {
  readonly title: string
  readonly description?: ReactNode
  readonly actions?: ReactNode
  readonly level?: 2 | 3
  readonly className?: string
}

export function SectionHeader({
  title,
  description,
  actions,
  level = 2,
  className,
}: SectionHeaderProps) {
  const Heading = level === 3 ? 'h3' : 'h2'
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0 space-y-1">
        <Heading className="text-section-title font-semibold text-ink">{title}</Heading>
        {description ? <p className="text-body-sm text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
