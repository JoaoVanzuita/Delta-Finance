import { RefreshCw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { DashboardBucket } from '@/features/dashboard/api'
import { useValueVisibility } from '@/features/dashboard/visibility'
import { cn } from '@/lib/cn'
import { formatCivilMonth, formatMonthShort } from '@/lib/format'

interface MonthHistoryBarsProps {
  /** Do mais antigo ao mais recente; o último é o mês de referência. */
  readonly buckets: readonly DashboardBucket[]
  readonly selectedMonth: string
  readonly onSelectMonth: (month: string) => void
  readonly isLoading?: boolean
  readonly isError?: boolean
  readonly onRetry?: () => void
}

function monthOf(bucket: DashboardBucket): string {
  return bucket.start.slice(0, 7)
}

function resultOf(bucket: DashboardBucket): number {
  return Number(bucket.result)
}

function resultLabel(bucket: DashboardBucket, hidden: boolean, format: (value: string) => string) {
  if (hidden) return 'valor oculto'
  if (bucket.expenseCoverage === 'UNKNOWN') return 'indisponível por cobertura'
  const value = resultOf(bucket)
  if (value > 0) return `sobrou ${format(bucket.result)}`
  if (value < 0)
    return `faltou ${format(bucket.result.startsWith('-') ? bucket.result.slice(1) : bucket.result)}`
  return 'equilíbrio'
}

/**
 * Histórico de seis meses do Início: o resultado de cada mês em uma barra compacta.
 *
 * A altura serve apenas ao desenho; o valor e a cobertura vêm da série do servidor. Cada barra é
 * um botão com alvo de 44 px e nome acessível, e a máscara remove a escala monetária da geometria.
 */
export function MonthHistoryBars({
  buckets,
  selectedMonth,
  onSelectMonth,
  isLoading = false,
  isError = false,
  onRetry,
}: MonthHistoryBarsProps) {
  const { hidden, formatMoney: formatVisibleMoney } = useValueVisibility()
  const max = Math.max(...buckets.map((bucket) => Math.abs(resultOf(bucket))), 0)

  return (
    <section
      data-dashboard-block="month-history"
      aria-labelledby="month-history-heading"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="month-history-heading" className="text-section-title font-semibold text-ink">
          Últimos seis meses
        </h2>
        <p className="text-caption text-ink-muted">Toque em um mês para abrir o resultado.</p>
      </div>

      {isLoading ? (
        <div role="status">
          <span className="sr-only">Carregando histórico de meses…</span>
          <Skeleton className="h-36 rounded-panel" />
        </div>
      ) : null}

      {isError ? (
        <div role="alert" className="rounded-card border border-warning/40 bg-warning-soft p-4">
          <p className="text-body-sm font-semibold text-ink">Histórico indisponível</p>
          <p className="mt-1 text-caption text-ink-muted">
            O resultado do mês continua válido. Tente carregar os meses novamente.
          </p>
          {onRetry ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={onRetry}
              leadingIcon={<RefreshCw aria-hidden="true" className="size-4" />}
            >
              Tentar novamente
            </Button>
          ) : null}
        </div>
      ) : null}

      {!isLoading && !isError ? (
        <ul
          aria-label="Resultado dos últimos seis meses"
          className="grid grid-cols-6 gap-1 rounded-panel border border-line bg-surface p-3"
        >
          {buckets.map((bucket) => {
            const month = monthOf(bucket)
            const current = month === selectedMonth
            const value = resultOf(bucket)
            const unavailable = bucket.expenseCoverage === 'UNKNOWN'
            const height =
              hidden || unavailable || max === 0 ? 0 : Math.max(4, (Math.abs(value) / max) * 100)
            return (
              <li key={bucket.start} className="min-w-0">
                <button
                  type="button"
                  aria-current={current ? 'date' : undefined}
                  aria-label={`${formatCivilMonth(month)}: ${resultLabel(bucket, hidden, formatVisibleMoney)}`}
                  onClick={() => onSelectMonth(month)}
                  className={cn(
                    'flex min-h-11 w-full flex-col items-center gap-1 rounded-control px-1 py-1 text-center hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
                    current ? 'bg-surface-muted' : '',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="relative flex h-20 w-full items-center justify-center"
                  >
                    <span className="absolute inset-x-1 top-1/2 h-px bg-line" />
                    {height > 0 ? (
                      <span
                        className={cn(
                          'absolute w-full max-w-4 rounded-sm',
                          value >= 0 ? 'bottom-1/2 bg-income' : 'top-1/2 bg-expense',
                        )}
                        style={{ height: `${height / 2}%` }}
                      />
                    ) : null}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'text-caption font-semibold',
                      value > 0 ? 'text-income' : value < 0 ? 'text-expense' : 'text-ink-muted',
                    )}
                  >
                    {hidden || unavailable ? '—' : value > 0 ? '+' : value < 0 ? '−' : '='}
                  </span>
                  <span
                    className={cn(
                      'text-caption',
                      current ? 'font-bold text-ink' : 'text-ink-muted',
                    )}
                  >
                    {formatMonthShort(month)}
                  </span>
                  {bucket.expenseCoverage === 'PARTIAL' ? (
                    <span className="text-[0.65rem] leading-none text-ink-muted">parcial</span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
