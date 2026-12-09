import { cn } from '@/lib/cn'

import { meterStateFor, type MeterState } from './meter-state'

export interface MeterBarProps {
  /** Quanto já foi usado e o total; só a razão importa (barra, não valor). */
  readonly value: number
  readonly max: number
  /** Nome acessível (ex.: `Alimentação`). */
  readonly label: string
  /** Estado explícito; sem ele é derivado: ≥ 100% estouro, ≥ 80% perto, senão ok. */
  readonly state?: MeterState
  readonly size?: 'sm' | 'md'
  readonly className?: string
}

const FILL: Record<MeterState, string> = {
  ok: 'bg-ink',
  near: 'bg-attention',
  over: 'bg-danger',
}

const STATE_TEXT: Record<MeterState, string> = {
  ok: '',
  near: ', perto do limite',
  over: ', acima do limite',
}

/**
 * Barra de progresso com estado: tinta (ok), âmbar (perto) e vermelho (estouro).
 * O estado também vai no texto acessível; cor nunca é o único portador.
 */
export function MeterBar({ value, max, label, state, size = 'md', className }: MeterBarProps) {
  const safeMax = max > 0 ? max : 0
  const safeValue = Number.isFinite(value) && value > 0 ? value : 0
  const ratio = safeMax > 0 ? safeValue / safeMax : safeValue > 0 ? 1 : 0
  const resolved = state ?? meterStateFor(safeValue, safeMax)
  const percent = Math.round(ratio * 100)

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, percent)}
      aria-valuetext={`${percent}%${STATE_TEXT[resolved]}`}
      data-state={resolved}
      className={cn(
        'w-full overflow-hidden rounded-pill bg-track',
        size === 'sm' ? 'h-1' : 'h-2',
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-pill transition-[width] duration-[var(--motion-base)] ease-[var(--ease-standard)]',
          FILL[resolved],
        )}
        style={{ width: `${Math.min(100, percent)}%` }}
      />
    </div>
  )
}
