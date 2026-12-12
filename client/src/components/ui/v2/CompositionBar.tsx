import { cn } from '@/lib/cn'
import { HIDDEN_VALUE_LABEL, useValueVisibility } from '@/features/dashboard/visibility'

import { composition } from './composition'
import { Money } from './Money'
import { splitMoney } from './money-parts'

export interface CompositionPart {
  readonly key: string
  readonly label: string
  /** Decimal em texto. */
  readonly value: string
  /** Sempre `var(--df-…)`. */
  readonly color: string
  /** Quando presente, a linha da legenda do `CompositionDonut` vira link (ex.: Extrato da categoria). */
  readonly href?: string
}

export interface CompositionBarProps {
  readonly label: string
  readonly parts: readonly CompositionPart[]
  readonly legend?: boolean
  /** Limite de itens; o resto vira "Outros". */
  readonly max?: number
  readonly className?: string
}

const OTHERS_COLOR = 'var(--df-category-neutral)'

export function groupParts(parts: readonly CompositionPart[], max?: number): CompositionPart[] {
  if (max === undefined || max < 2 || parts.length <= max) return [...parts]
  const head = parts.slice(0, max - 1)
  const rest = parts.slice(max - 1)
  const sum = rest.reduce((acc, p) => acc + (Number(p.value) > 0 ? Number(p.value) : 0), 0)
  return [...head, { key: 'others', label: 'Outros', value: sum.toFixed(2), color: OTHERS_COLOR }]
}

/** Barra empilhada de composição com legenda; valores respeitam "ocultar valores". */
export function CompositionBar({
  label,
  parts,
  legend = true,
  max,
  className,
}: CompositionBarProps) {
  const { hidden } = useValueVisibility()
  const grouped = groupParts(parts, max)
  const shares = composition(grouped.map((p) => ({ key: p.key, value: Number(p.value) })))
  const percent = (i: number) => Math.round((shares[i]?.share ?? 0) * 100)

  const summary = grouped
    .map((p, i) =>
      hidden
        ? `${p.label} ${percent(i)}%`
        : `${p.label} ${splitMoney(p.value, 'BRL', 'never').text} (${percent(i)}%)`,
    )
    .join(', ')

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div
        role="img"
        aria-label={`${label}: ${summary || HIDDEN_VALUE_LABEL}`}
        className="flex h-2.5 w-full overflow-hidden rounded-pill bg-line"
      >
        {grouped.map((p, i) => (
          <span
            key={p.key}
            data-segment={p.key}
            style={{ width: `${(shares[i]?.share ?? 0) * 100}%`, background: p.color }}
            className="h-full"
          />
        ))}
      </div>
      {legend ? (
        <dl className="flex flex-col gap-2">
          {grouped.map((p, i) => (
            <div key={p.key} className="flex items-center gap-2 text-secondary">
              <span
                aria-hidden="true"
                style={{ background: p.color }}
                className="size-2.5 shrink-0 rounded-pill"
              />
              <dt className="min-w-0 flex-1 truncate text-ink">{p.label}</dt>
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
