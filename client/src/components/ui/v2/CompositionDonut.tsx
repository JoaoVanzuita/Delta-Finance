import { Link } from 'react-router'

import { cn } from '@/lib/cn'
import { HIDDEN_VALUE_LABEL, useValueVisibility } from '@/features/dashboard/visibility'

import { groupParts, type CompositionPart } from './CompositionBar'
import { composition } from './composition'
import { Money } from './Money'
import { splitMoney } from './money-parts'

export interface CompositionDonutProps {
  readonly label: string
  readonly parts: readonly CompositionPart[]
  /** Legenda curta no centro, acima do total (`Gastos`). */
  readonly caption?: string
  /** Limite de itens; o resto vira "Outros". */
  readonly max?: number
  /** Legenda ao lado. Desligue quando uma lista logo abaixo já nomeia cada parte. */
  readonly legend?: boolean
  readonly className?: string
}

const RADIUS = 40
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
/** Folga entre fatias, em unidades do perímetro, para separar cores vizinhas. */
const GAP = 1.4

/**
 * Donut de composição com o total no centro e a legenda ao lado (opcional). É a composição dos
 * Gastos no Início; a `CompositionBar` segue disponível para os demais usos.
 * Valores respeitam "ocultar valores"; cor nunca é o único portador (legenda com nome e %).
 */
export function CompositionDonut({
  label,
  parts,
  caption,
  max,
  legend = true,
  className,
}: CompositionDonutProps) {
  const { hidden } = useValueVisibility()
  const grouped = groupParts(parts, max)
  const shares = composition(grouped.map((p) => ({ key: p.key, value: Number(p.value) })))
  const percent = (i: number) => Math.round((shares[i]?.share ?? 0) * 100)
  const total = grouped.reduce((sum, p) => sum + (Number(p.value) > 0 ? Number(p.value) : 0), 0)

  const summary = grouped
    .map((p, i) =>
      hidden
        ? `${p.label} ${percent(i)}%`
        : `${p.label} ${splitMoney(p.value, 'BRL', 'never').text} (${percent(i)}%)`,
    )
    .join(', ')

  const arcs = grouped.map((p, i) => {
    const share = shares[i]?.share ?? 0
    const before = shares.slice(0, i).reduce((sum, item) => sum + item.share, 0)
    const length = Math.max(0, share * CIRCUMFERENCE - (grouped.length > 1 ? GAP : 0))
    return { key: p.key, color: p.color, length, offset: before * CIRCUMFERENCE }
  })

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-center sm:gap-8',
        className,
      )}
    >
      <div className="relative size-40 shrink-0 sm:size-64">
        <svg
          role="img"
          aria-label={`${label}: ${summary || HIDDEN_VALUE_LABEL}`}
          viewBox="0 0 100 100"
          className="size-full -rotate-90"
        >
          <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="12" className="stroke-line" />
          {arcs.map((arc) => (
            <circle
              key={arc.key}
              data-segment={arc.key}
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              strokeWidth="12"
              strokeDasharray={`${arc.length} ${CIRCUMFERENCE - arc.length}`}
              strokeDashoffset={-arc.offset}
              style={{ stroke: arc.color }}
            />
          ))}
        </svg>
        <div
          aria-hidden="true"
          className="absolute inset-0 flex flex-col items-center justify-center text-center"
        >
          {caption ? <span className="text-secondary text-ink-muted">{caption}</span> : null}
          <span className="text-copy font-semibold text-ink sm:text-title">
            <Money value={total.toFixed(2)} hideCents />
          </span>
        </div>
      </div>

      {legend ? (
        <dl className="flex w-full min-w-0 max-w-72 flex-col gap-2 sm:flex-1">
          {grouped.map((p, i) => (
            <div
              key={p.key}
              className={cn(
                'relative flex min-h-11 items-center gap-2 rounded-control px-2 text-copy',
                p.href && 'hover:bg-surface-muted',
              )}
            >
              <span
                aria-hidden="true"
                style={{ background: p.color }}
                className="size-2.5 shrink-0 rounded-pill"
              />
              <dt className="min-w-0 flex-1 truncate text-ink">
                {p.href ? (
                  <Link
                    to={p.href}
                    className="rounded-control after:absolute after:inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {p.label}
                  </Link>
                ) : (
                  p.label
                )}
              </dt>
              <dd className="m-0 flex items-baseline gap-2">
                <Money value={p.value} bare />
                <span className="numeric w-10 text-right text-ink-muted">{percent(i)}%</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  )
}
