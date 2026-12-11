import { connectionsApi, investmentsApi, type InvestmentHolding } from '@/lib/api/finance'
import { useEffect, useMemo, useState } from 'react'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import {
  CompositionBar,
  HeroFigure,
  ListRow,
  ListSection,
  MonthHeader,
  Money,
} from '@/components/ui/v2'
import { PageFrame } from '@/components/ui/v2/PageFrame'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { ApiError } from '@/lib/api/problem'
import { invalidateAccountViews, invalidateInvestmentViews } from '@/lib/invalidation'
import { useMonthParam } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'

import { InvestmentHoldingDrawer } from '../components/InvestmentHoldingDrawer'
import { InvestmentIncomeSection } from '../components/InvestmentIncomeSection'
import { InvestmentPerimeterSuggestions } from '../components/InvestmentPerimeterSuggestions'
import { formatReturnRate } from '../format'
import { assetClassLabel } from '../labels'

function scrollToProventos() {
  document.getElementById('proventos')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

export function InvestmentsPage() {
  return (
    <ValueVisibilityProvider>
      <InvestmentsContent />
    </ValueVisibilityProvider>
  )
}

/**
 * Investimentos v2 (F33): uma tela sem abas. O herói é o rendimento do mês (R$ e %), seguido das
 * posições por classe (lista) e de uma linha de proventos do ano que abre a lista. O resultado da
 * instituição fica só no detalhe da posição; a cobertura técnica mora em Configurações.
 */
function InvestmentsContent() {
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { month, setMonth } = useMonthParam()
  const [openHolding, setOpenHolding] = useState<InvestmentHolding | null>(null)

  const overviewQuery = useQuery({
    queryKey: queryKeys.investmentOverview,
    queryFn: investmentsApi.investmentOverview,
  })
  const returnsQuery = useQuery({
    queryKey: queryKeys.investmentReturns(month, month),
    queryFn: () => investmentsApi.investmentReturns(undefined, month),
  })
  const holdingsQuery = useQuery({
    queryKey: queryKeys.investmentHoldingsActive,
    queryFn: () => investmentsApi.investmentHoldings('ACTIVE'),
  })
  const incomeQuery = useQuery({
    queryKey: queryKeys.investmentIncome,
    queryFn: () => investmentsApi.investmentIncome(),
  })
  const suggestionsQuery = useQuery({
    queryKey: queryKeys.investmentPerimeterSuggestions,
    queryFn: investmentsApi.investmentPerimeterSuggestions,
  })
  const connectionsQuery = useQuery({
    queryKey: queryKeys.connections,
    queryFn: connectionsApi.connections,
    enabled: Boolean(suggestionsQuery.data?.items.length),
  })

  const overview = overviewQuery.data
  const selected = returnsQuery.data?.months?.at(-1) ?? null
  const holdings = useMemo(() => holdingsQuery.data?.items ?? [], [holdingsQuery.data])
  const connectionNames = new Map(
    (connectionsQuery.data?.items ?? []).map((connection) => [
      connection.id,
      connection.displayName ??
        connection.institutionName ??
        `Conexão ${connection.id.slice(0, 8)}`,
    ]),
  )

  const invalidate = () => {
    void invalidateInvestmentViews(queryClient)
  }
  const confirmPerimeter = () => {
    void Promise.all([invalidateInvestmentViews(queryClient), invalidateAccountViews(queryClient)])
  }

  // `?tab=income` (endereço antigo da aba Proventos) rola até a seção de proventos.
  const scrollToIncome = searchParams.get('tab') === 'income' && Boolean(incomeQuery.data)
  useEffect(() => {
    if (scrollToIncome) scrollToProventos()
  }, [scrollToIncome])

  const gain = selected?.gain ?? null
  const negative = gain !== null && Number(gain) < 0

  return (
    <PageFrame width="narrow" className="pb-6">
      <MonthHeader month={month} onChange={setMonth} />

      {overviewQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar os investimentos">
          {overviewQuery.error instanceof ApiError
            ? overviewQuery.error.message
            : 'Tente novamente em instantes.'}
        </Alert>
      ) : null}
      {overviewQuery.isLoading ? (
        <div className="space-y-4 px-4" role="status" aria-live="polite">
          <span className="sr-only">Carregando investimentos…</span>
          <Skeleton className="h-32 rounded-panel" />
          <Skeleton className="h-48 rounded-card" />
        </div>
      ) : null}

      {overview ? (
        <>
          <HeroFigure
            caption="Rendimento do mês"
            value={gain}
            tone={negative ? 'danger' : gain !== null ? 'income' : 'ink'}
            visibilityToggle
          >
            <p className="text-copy text-ink-muted">
              {selected?.rate != null ? `${formatReturnRate(selected.rate)} no mês · ` : null}
              <Money value={overview.totalValue} bare /> investidos
            </p>
            {selected && selected.quality !== 'COMPLETE' ? (
              <p className="mt-1 text-secondary text-ink-muted">Dados parciais neste mês.</p>
            ) : null}
          </HeroFigure>

          {overview.allocation.length > 0 ? (
            <div className="px-4 pt-2">
              <CompositionBar
                label="Alocação"
                parts={overview.allocation.map((entry, index) => ({
                  key: entry.assetClass,
                  label: assetClassLabel(entry.assetClass),
                  value: entry.value,
                  color: `var(--df-category-${(index % 12) + 1})`,
                }))}
              />
            </div>
          ) : null}

          {suggestionsQuery.data ? (
            <InvestmentPerimeterSuggestions
              suggestions={suggestionsQuery.data}
              connectionNames={connectionNames}
              onConfirmed={confirmPerimeter}
            />
          ) : null}

          <div className="px-4">
            {overview.allocation.length === 0 ? (
              <p className="pt-7 text-copy text-ink-muted">Nenhuma posição ativa.</p>
            ) : null}
            {overview.allocation.map((entry) => (
              <ListSection
                key={entry.assetClass}
                title={assetClassLabel(entry.assetClass)}
                total={<Money value={entry.value} bare />}
              >
                {holdings
                  .filter((holding) => holding.assetClass === entry.assetClass)
                  .map((holding) => (
                    <ListRow
                      key={holding.id}
                      title={holding.name ?? 'Posição sem nome'}
                      subtitle={holding.code ?? undefined}
                      value={<Money value={holding.balance} bare />}
                      chevron
                      onClick={() => setOpenHolding(holding)}
                    />
                  ))}
              </ListSection>
            ))}

            <ul className="mt-7 divide-y divide-divider overflow-hidden rounded-card bg-surface py-1">
              <ListRow
                title="Proventos recebidos"
                subtitle="Últimos 12 meses"
                value={
                  incomeQuery.data && incomeQuery.data.source !== 'UNAVAILABLE' ? (
                    <Money value={incomeQuery.data.total} bare tone="income" />
                  ) : undefined
                }
                chevron
                onClick={scrollToProventos}
              />
            </ul>

            {incomeQuery.data ? (
              <InvestmentIncomeSection
                income={incomeQuery.data}
                holdings={holdings}
                onChanged={invalidate}
              />
            ) : null}
          </div>
        </>
      ) : null}

      <InvestmentHoldingDrawer
        holding={openHolding}
        open={Boolean(openHolding)}
        onClose={() => setOpenHolding(null)}
        onChanged={invalidate}
      />
    </PageFrame>
  )
}
