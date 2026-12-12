import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

import type { MoneyTone } from './Money'

const TONE_CLASSES: Record<MoneyTone, string> = {
  ink: 'text-ink',
  income: 'text-income',
  danger: 'text-danger',
  muted: 'text-ink-muted',
}

export interface StatProps {
  /** Rótulo visível acima do valor (`Entrou`, `Entradas`). */
  readonly label: string
  readonly value: ReactNode
  /** Cor do valor; o rótulo fica sempre em tinta atenuada. */
  readonly tone?: MoneyTone
  readonly align?: 'start' | 'end'
  /** Quando presente, o bloco inteiro vira link (o rótulo carrega o link). */
  readonly href?: string
  readonly className?: string
}

/**
 * Par rótulo + valor. Renderiza um `<div>` com `<dt>` e `<dd>`; o pai fornece o `<dl>`.
 */
export function Stat({ label, value, tone = 'ink', align = 'start', href, className }: StatProps) {
  return (
    <div
      className={cn(
        'min-w-0',
        align === 'end' ? 'text-end' : 'text-start',
        href ? 'relative' : '',
        className,
      )}
    >
      <dt className="text-secondary font-normal text-ink-muted">
        {href ? (
          <Link
            to={href}
            className="rounded-pill after:absolute after:inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className={TONE_CLASSES[tone]}>{value}</dd>
    </div>
  )
}
