import { RefreshCw, SearchX, WalletCards } from 'lucide-react'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import type { DashboardBalanceQuality } from '@/features/dashboard/api'
import { formatDateTime } from '@/features/dashboard/format'

export function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Carregando dashboard…</span>
      <section
        data-testid="dashboard-skeleton-hero"
        className="rounded-panel border border-line bg-surface p-5 min-h-[630px] sm:p-7 lg:min-h-[374px]"
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div>
            <Skeleton className="h-4 w-32" />
            <Skeleton className="mt-3 h-12 w-64 max-w-full" />
            <Skeleton className="mt-4 h-3 w-56 max-w-full" />
            <Skeleton className="mt-2 h-3 w-48 max-w-full" />
            <Skeleton className="mt-4 h-3 w-72 max-w-full" />
          </div>
          <div className="rounded-card border border-line p-4">
            <Skeleton className="h-4 w-40" />
            <div className="mt-4 space-y-3">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-6 w-36" />
            </div>
          </div>
        </div>
      </section>
      <div
        data-testid="dashboard-skeleton-attention"
        className="space-y-3 min-h-[525px] lg:min-h-[315px]"
      >
        <Skeleton className="h-6 w-40" />
        <div className="grid gap-2 lg:grid-cols-2">
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      </div>
      <section
        data-testid="dashboard-skeleton-chart"
        className="space-y-3 min-h-[561px] lg:min-h-[587px]"
      >
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-10 w-64 max-w-full" />
        <Skeleton className="h-72 rounded-panel" />
      </section>
      <section
        data-testid="dashboard-skeleton-movements"
        className="space-y-3 min-h-[368px] lg:min-h-[317px]"
      >
        <Skeleton className="h-6 w-48" />
        <div className="space-y-1">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="flex min-h-16 items-center gap-3 rounded-card border border-line bg-surface px-3 py-2.5"
            >
              <Skeleton className="size-9 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export function DashboardError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <section role="alert" className="rounded-card border border-expense/30 bg-expense-soft p-5">
      <h2 className="text-section-title font-semibold text-ink">
        Não foi possível carregar o dashboard
      </h2>
      <p className="mt-1 max-w-prose text-body-sm text-ink-muted">{message}</p>
      {onRetry ? (
        <Button
          type="button"
          className="mt-4"
          onClick={onRetry}
          leadingIcon={<RefreshCw aria-hidden="true" className="size-4" />}
        >
          Tentar novamente
        </Button>
      ) : null}
    </section>
  )
}

export function DashboardPartialError({
  title,
  message,
  onRetry,
}: {
  title: string
  message: string
  onRetry?: () => void
}) {
  return (
    <div role="alert" className="rounded-card border border-warning/40 bg-warning-soft p-4">
      <p className="text-body-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 text-caption text-ink-muted">{message}</p>
      {onRetry ? (
        <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
          Tentar novamente
        </Button>
      ) : null}
    </div>
  )
}

export function DashboardEmptyPeriod({
  filtered,
  previousPeriodLabel,
  onPreviousPeriod,
  onClearFilters,
}: {
  readonly filtered: boolean
  readonly previousPeriodLabel?: string
  readonly onPreviousPeriod?: () => void
  readonly onClearFilters?: () => void
}) {
  const action =
    filtered && onClearFilters ? (
      <Button type="button" variant="secondary" onClick={onClearFilters}>
        Limpar filtros
      </Button>
    ) : previousPeriodLabel && onPreviousPeriod ? (
      <Button type="button" variant="secondary" onClick={onPreviousPeriod}>
        Ver {previousPeriodLabel}
      </Button>
    ) : null
  return (
    <EmptyState
      icon={filtered ? <SearchX className="size-5" /> : <WalletCards className="size-5" />}
      title={filtered ? 'Nenhum resultado para estes filtros' : 'Nenhuma movimentação no período'}
      description={
        filtered
          ? 'Os totais oficiais estão zerados porque nenhuma entrada corresponde aos filtros atuais. Remova os filtros ou amplie o período.'
          : previousPeriodLabel
            ? 'Não há receitas, despesas ou itens de fatura efetivados neste período. O mês atual pode ainda não ter lançamentos; abra o período anterior ou escolha outra data.'
            : 'Não há receitas, despesas ou itens de fatura efetivados neste período. Escolha outra semana, mês ou ano para consultar.'
      }
      action={action}
    />
  )
}

function coverageLabel(quality: DashboardBalanceQuality): string {
  switch (quality.coverageState) {
    case 'COMPLETE':
      return 'Cobertura completa'
    case 'PARTIAL':
      return 'Cobertura parcial'
    case 'UNKNOWN':
      return 'Cobertura desconhecida'
    case 'ERROR':
      return 'Cobertura com erro'
    default:
      return quality.manualAccountCount > 0 ? 'Dados manuais' : 'Sem conexões elegíveis'
  }
}

function freshnessLabel(quality: DashboardBalanceQuality): string | null {
  switch (quality.freshnessState) {
    case 'CURRENT':
      return null
    case 'POSSIBLY_OUTDATED':
      return 'Desatualizado'
    default:
      return 'Frescor não informado'
  }
}

function coverageNeedsReview(quality: DashboardBalanceQuality): boolean {
  return ['PARTIAL', 'UNKNOWN', 'ERROR'].includes(quality.coverageState)
}

function confidenceExplanation(quality: DashboardBalanceQuality): string | null {
  const coverageIssue = coverageNeedsReview(quality)
  const freshnessIssue = quality.freshnessState !== 'CURRENT'
  if (!coverageIssue && !freshnessIssue) {
    return null
  }
  if (coverageIssue && freshnessIssue) {
    return 'Cobertura e frescor são estados independentes: o valor conhecido continua válido para as contas exibidas, mas parte dos dados pode estar ausente e a referência não está atualizada.'
  }
  if (coverageIssue) {
    return 'O valor conhecido continua válido para as contas exibidas; parte dos saldos pode estar ausente ou não informada. Cobertura parcial não significa zero.'
  }
  return 'O total conhecido permanece válido e não é parcial; apenas a referência não está atualizada.'
}

/**
 * Referência, frescor e cobertura do saldo.
 *
 * Referência e selo de frescor permanecem na mesma linha/quebra controlada (resolvendo `VIS-004`),
 * enquanto a cobertura é um estado visualmente distinto. Nenhum rótulo chama cobertura parcial de
 * “saldo total”.
 */
export function BalanceStatus({
  referenceAt,
  quality,
}: {
  readonly referenceAt?: string | null
  readonly quality: DashboardBalanceQuality
}) {
  const freshness = freshnessLabel(quality)
  const coverage = coverageLabel(quality)
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-muted">
        <span>Referência dos saldos: {formatDateTime(referenceAt)}</span>
        {freshness ? (
          <Badge
            variant={quality.freshnessState === 'POSSIBLY_OUTDATED' ? 'warning' : 'neutral'}
            className="whitespace-nowrap"
          >
            {freshness}
          </Badge>
        ) : null}
      </p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption">
        <span
          className={
            quality.coverageState === 'COMPLETE'
              ? 'font-medium text-income'
              : 'font-medium text-ink'
          }
        >
          {coverage}
        </span>
        {coverageNeedsReview(quality) ? (
          <Link
            to="/settings/integration"
            className="font-semibold text-action underline underline-offset-4 hover:text-action-hover"
          >
            Revisar cobertura
          </Link>
        ) : null}
        {quality.freshnessState !== 'CURRENT' ? (
          <Link
            to="/settings/integration"
            className="font-semibold text-action underline underline-offset-4 hover:text-action-hover"
          >
            Verificar dados
          </Link>
        ) : null}
      </p>
      {confidenceExplanation(quality) ? (
        <p className="text-caption leading-relaxed text-ink-muted">
          {confidenceExplanation(quality)}
        </p>
      ) : null}
    </div>
  )
}
