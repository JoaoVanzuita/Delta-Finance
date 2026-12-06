import { BarChart3 } from 'lucide-react'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { DashboardSummary } from '@/features/dashboard/api'
import {
  monthResultVerdict,
  type ResultCoverage,
  type ResultPeriodMode,
} from '@/features/dashboard/format'
import { MoneyText, useValueVisibility } from '@/features/dashboard/visibility'
import { cn } from '@/lib/cn'

export type MonthResultEmptyState = 'none' | 'checking' | 'confirmed' | 'failed'

interface MonthResultCardProps {
  readonly summary: DashboardSummary
  readonly month: string
  readonly mode: ResultPeriodMode
  readonly emptyState?: MonthResultEmptyState
  readonly onRetryEmptyProof?: () => void
  readonly onOpenAnalysis?: () => void
}

function coverageOf(summary: DashboardSummary): ResultCoverage {
  const coverage = summary.expenseQuality?.coverage
  return coverage === 'PARTIAL' || coverage === 'UNKNOWN' ? coverage : 'COMPLETE'
}

/**
 * Primeiro bloco do Início: veredito em português, Entrou, Saiu e Sobrou do mesmo recorte.
 *
 * Os montantes vêm do resumo do servidor; o componente só decide a frase pelo sinal do resultado.
 * A máscara é aplicada no veredito e em cada valor por meio do formatador do contexto.
 */
export function MonthResultCard({
  summary,
  month,
  mode,
  emptyState = 'none',
  onRetryEmptyProof,
  onOpenAnalysis,
}: MonthResultCardProps) {
  const { hidden, formatMoney } = useValueVisibility()
  const coverage = coverageOf(summary)
  const empty = emptyState === 'confirmed'
  const verdict = monthResultVerdict({
    month,
    mode,
    periodStart: summary.periodStart,
    periodEnd: summary.periodEnd,
    income: summary.income,
    result: summary.periodResult,
    hidden,
    empty,
    coverage,
    formatMoney,
  })
  const unknown = coverage === 'UNKNOWN'
  const headline =
    emptyState === 'checking'
      ? 'Conferindo se houve movimentações…'
      : emptyState === 'failed'
        ? 'Não foi possível confirmar se houve movimentações'
        : verdict.headline
  const showAmounts = emptyState === 'none'

  return (
    <section
      data-dashboard-block="month-result"
      aria-labelledby="month-result-heading"
      className="rounded-panel border border-line bg-surface px-5 py-6 shadow-[var(--shadow-card)] sm:px-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="month-result-heading" className="text-body-sm font-semibold text-ink-muted">
            Resultado do mês
          </h2>
          <p
            className={cn(
              'mt-2 max-w-prose text-section-title font-bold tracking-tight',
              verdict.tone === 'positive'
                ? 'text-income'
                : verdict.tone === 'negative'
                  ? 'text-expense'
                  : 'text-ink',
            )}
            aria-live="polite"
          >
            {headline}
          </p>
          <p className="mt-1 text-caption text-ink-muted">{verdict.periodLabel}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {coverage === 'PARTIAL' ? <Badge variant="warning">Dados parciais</Badge> : null}
          {onOpenAnalysis ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onOpenAnalysis}
              leadingIcon={<BarChart3 aria-hidden="true" className="size-4" />}
            >
              Ver análise
            </Button>
          ) : null}
        </div>
      </div>

      {showAmounts ? (
        <dl className="mt-5 grid gap-x-6 gap-y-3 border-t border-line pt-4 sm:grid-cols-3">
          <div>
            <dt className="text-body-sm text-ink-muted">Entrou</dt>
            <dd className="numeric mt-1 text-metric-sm font-semibold text-income">
              <MoneyText value={summary.income} />
            </dd>
          </div>
          <div>
            <dt className="text-body-sm text-ink-muted">Saiu</dt>
            <dd className="numeric mt-1 text-metric-sm font-semibold text-expense">
              {unknown ? (
                <span className="text-body-sm font-medium text-ink-muted">Indisponível</span>
              ) : (
                <MoneyText value={summary.expenses} />
              )}
            </dd>
          </div>
          <div>
            <dt className="text-body-sm font-semibold text-ink">Sobrou</dt>
            <dd
              className={cn(
                'numeric mt-1 text-metric-sm font-bold',
                verdict.tone === 'positive'
                  ? 'text-income'
                  : verdict.tone === 'negative'
                    ? 'text-expense'
                    : 'text-ink',
              )}
            >
              {unknown ? (
                <span className="text-body-sm font-medium text-ink-muted">Indisponível</span>
              ) : (
                <MoneyText value={summary.periodResult} />
              )}
            </dd>
          </div>
        </dl>
      ) : null}

      {emptyState === 'failed' ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="text-caption text-ink-muted">
            O resultado zero pode ser ausência de atividade ou falha na conferência.
          </p>
          {onRetryEmptyProof ? (
            <Button type="button" variant="secondary" size="sm" onClick={onRetryEmptyProof}>
              Tentar novamente
            </Button>
          ) : null}
        </div>
      ) : null}

      {unknown ? (
        <p className="mt-4 text-caption leading-relaxed text-ink-muted">
          As entradas conhecidas continuam disponíveis. Saiu e Sobrou dependem da cobertura das
          fontes deste período.{' '}
          <Link
            to="/settings/integration"
            className="font-semibold text-action underline underline-offset-4"
          >
            Revisar conexões
          </Link>
        </p>
      ) : null}
    </section>
  )
}
