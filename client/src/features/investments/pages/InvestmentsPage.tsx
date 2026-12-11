import {
  connectionsApi,
  investmentsApi,
  type InvestmentHolding,
  type InvestmentIncomeItem,
} from '@/lib/api/finance'
import { useMemo, useState } from 'react'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Sheet } from '@/components/ui/v2/Sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { HeroFigure, ListRow, ListSection, MonthHeader, Money } from '@/components/ui/v2'
import { PageFrame } from '@/components/ui/v2/PageFrame'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { ApiError } from '@/lib/api/problem'
import { invalidateAccountViews, invalidateInvestmentViews } from '@/lib/invalidation'
import { useMonthParam } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'

import { InvestmentHoldingDrawer } from '../components/InvestmentHoldingDrawer'
import { InvestmentIncomeForm } from '../components/InvestmentIncomeForm'
import { InvestmentIncomeSection } from '../components/InvestmentIncomeSection'
import { InvestmentPerimeterSuggestions } from '../components/InvestmentPerimeterSuggestions'
import { formatReturnRate } from '../format'
import { assetClassLabel } from '../labels'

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
  // `?tab=income` (endereço antigo da aba Proventos) abre a lista de proventos.
  const [incomeOpen, setIncomeOpen] = useState(searchParams.get('tab') === 'income')
  const [incomeForm, setIncomeForm] = useState<'new' | InvestmentIncomeItem | null>(null)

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

            <ListSection title="Proventos recebidos">
              <ListRow
                title="Últimos 12 meses"
                value={
                  incomeQuery.data && incomeQuery.data.source !== 'UNAVAILABLE' ? (
                    <Money value={incomeQuery.data.total} bare tone="income" />
                  ) : undefined
                }
                chevron
                onClick={() => setIncomeOpen(true)}
              />
            </ListSection>
          </div>
        </>
      ) : null}

      <InvestmentHoldingDrawer
        holding={openHolding}
        open={Boolean(openHolding)}
        onClose={() => setOpenHolding(null)}
        onChanged={invalidate}
      />

      <Sheet
        open={incomeOpen}
        onClose={() => {
          setIncomeOpen(false)
          setIncomeForm(null)
        }}
        title={
          incomeForm === null
            ? 'Proventos'
            : incomeForm === 'new'
              ? 'Registrar provento manual'
              : 'Editar provento manual'
        }
        size="lg"
      >
        {incomeForm ? (
          <InvestmentIncomeForm
            holdings={holdings}
            initial={incomeForm === 'new' ? undefined : incomeForm}
            onSaved={() => {
              setIncomeForm(null)
              invalidate()
            }}
            onCancel={() => setIncomeForm(null)}
            embedded
          />
        ) : incomeQuery.data ? (
          <section aria-labelledby="investment-income-heading">
            <h2 id="investment-income-heading" className="sr-only">
              Proventos
            </h2>
            <InvestmentIncomeSection
              income={incomeQuery.data}
              onCreate={() => setIncomeForm('new')}
              onEdit={(item) => setIncomeForm(item)}
              onChanged={invalidate}
            />
          </section>
        ) : (
          <p role="status" className="text-body-sm text-ink-muted">
            Carregando proventos…
          </p>
        )}
      </Sheet>
    </PageFrame>
  )
}
