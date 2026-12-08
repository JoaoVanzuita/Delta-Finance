import {
  connectionsApi,
  investmentsApi,
  type InvestmentHolding,
  type InvestmentIncomeItem,
} from '@/lib/api/finance'
import { useState } from 'react'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Search } from 'lucide-react'
import { useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { MonthStepper } from '@/components/ui/month-stepper'
import { PageHeader } from '@/components/ui/page-header'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/tabs'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { ApiError } from '@/lib/api/problem'
import { plural } from '@/lib/format'
import { invalidateAccountViews, invalidateInvestmentViews } from '@/lib/invalidation'
import { useMonthParam } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'
import { InvestmentAllocation } from '../components/InvestmentAllocation'
import { InvestmentContributionsSection } from '../components/InvestmentContributionsSection'
import { InvestmentCoverage } from '../components/InvestmentCoverage'
import { InvestmentHoldingDrawer } from '../components/InvestmentHoldingDrawer'
import { InvestmentHistorySection } from '../components/InvestmentHistorySection'
import { InvestmentHoldings } from '../components/InvestmentHoldings'
import { InvestmentIncomeForm } from '../components/InvestmentIncomeForm'
import { InvestmentIncomeSection } from '../components/InvestmentIncomeSection'
import { InvestmentPerimeterSuggestions } from '../components/InvestmentPerimeterSuggestions'
import { InvestmentReturnSection } from '../components/InvestmentReturnSection'
import { InvestmentSummary } from '../components/InvestmentSummary'
import { ASSET_CLASS_LABELS } from '../labels'

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Ativas' },
  { value: 'CLOSED', label: 'Encerradas' },
  { value: 'UNAVAILABLE', label: 'Indisponíveis' },
  { value: 'PENDING', label: 'Pendentes' },
  { value: 'ALL', label: 'Todas' },
] as const

const CONTRIBUTION_RANGES = [
  { months: 1, label: 'Mês atual' },
  { months: 3, label: '3 meses' },
  { months: 6, label: '6 meses' },
  { months: 12, label: '12 meses' },
] as const

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function contributionRange(months: number): { from: string; to: string } {
  const today = new Date()
  const from = new Date(today.getFullYear(), today.getMonth() - (months - 1), 1)
  return { from: isoDate(from), to: isoDate(today) }
}

type InvestmentsTab = 'returns' | 'summary' | 'positions' | 'contributions' | 'income'

const TABS: readonly InvestmentsTab[] = [
  'returns',
  'summary',
  'positions',
  'contributions',
  'income',
]

function parseTab(value: string | null): InvestmentsTab {
  return TABS.includes(value as InvestmentsTab) ? (value as InvestmentsTab) : 'returns'
}

function searchParamsWithTab(params: URLSearchParams, tab: InvestmentsTab): URLSearchParams {
  const next = new URLSearchParams(params)
  if (tab === 'returns') next.delete('tab')
  else next.set('tab', tab)
  return next
}

/** Investimentos importados: rendimento, resumo, posições, aportes e proventos, sem recomendação. */
export function InvestmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { month, setMonth } = useMonthParam()
  const tab = parseTab(searchParams.get('tab'))
  const [status, setStatus] = useState<string>('ACTIVE')
  const [assetClass, setAssetClass] = useState<string>('')
  const [returnAssetClass, setReturnAssetClass] = useState<string>('')
  const [search, setSearch] = useState('')
  const [visibleCount, setVisibleCount] = useState(12)
  const [contributionMonths, setContributionMonths] = useState<number>(3)
  const [openHolding, setOpenHolding] = useState<InvestmentHolding | null>(null)
  const [incomeForm, setIncomeForm] = useState<'new' | InvestmentIncomeItem | null>(null)

  const overviewQuery = useQuery({
    queryKey: queryKeys.investmentOverview,
    queryFn: investmentsApi.investmentOverview,
  })
  const connectionsQuery = useQuery({
    queryKey: queryKeys.connections,
    queryFn: connectionsApi.connections,
    enabled: Boolean(overviewQuery.data),
  })
  const returnsQuery = useQuery({
    queryKey: queryKeys.investmentReturns(month, month, returnAssetClass || undefined),
    queryFn: () =>
      investmentsApi.investmentReturns(undefined, month, returnAssetClass || undefined),
    enabled: tab === 'returns',
  })
  const suggestionsQuery = useQuery({
    queryKey: queryKeys.investmentPerimeterSuggestions,
    queryFn: investmentsApi.investmentPerimeterSuggestions,
    enabled: tab === 'returns',
  })
  const holdingsQuery = useQuery({
    queryKey: queryKeys.investmentHoldingsPositions(status, assetClass || undefined),
    queryFn: () => investmentsApi.investmentHoldings(status, assetClass || undefined),
    enabled: tab === 'positions',
  })
  const activeHoldingsQuery = useQuery({
    queryKey: queryKeys.investmentHoldingsActive,
    queryFn: () => investmentsApi.investmentHoldings('ACTIVE'),
    enabled: tab === 'summary' || tab === 'income',
  })
  const incomeQuery = useQuery({
    queryKey: queryKeys.investmentIncome,
    queryFn: () => investmentsApi.investmentIncome(),
    enabled: tab === 'income',
  })
  const contributionsQuery = useQuery({
    queryKey: queryKeys.investmentContributions(contributionMonths),
    queryFn: () => {
      const range = contributionRange(contributionMonths)
      return investmentsApi.investmentContributions(range.from, range.to)
    },
    enabled: tab === 'contributions',
  })

  const overview = overviewQuery.data
  const connectionNames = new Map(
    (connectionsQuery.data?.items ?? []).map((connection) => [
      connection.id,
      connection.displayName ??
        connection.institutionName ??
        `Conexão ${connection.id.slice(0, 8)}`,
    ]),
  )
  const holdings = holdingsQuery.data?.items ?? []
  const searchTerm = search.trim().toLocaleLowerCase('pt-BR')
  const filteredHoldings = searchTerm
    ? holdings.filter((holding) =>
        [holding.name, holding.code, holding.isin]
          .filter(Boolean)
          .some((value) => String(value).toLocaleLowerCase('pt-BR').includes(searchTerm)),
      )
    : holdings
  const visibleHoldings = filteredHoldings.slice(0, visibleCount)

  const invalidate = () => {
    void invalidateInvestmentViews(queryClient)
  }

  const confirmPerimeter = () => {
    setReturnAssetClass('')
    void Promise.all([invalidateInvestmentViews(queryClient), invalidateAccountViews(queryClient)])
  }

  function selectTab(next: string) {
    setSearchParams(searchParamsWithTab(searchParams, next as InvestmentsTab), {
      replace: false,
    })
  }

  return (
    <ValueVisibilityProvider>
      <div className="space-y-6">
        <PageHeader
          title="Investimentos"
          description="Posições importadas do Meu Pluggy."
          actions={
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                void queryClient.invalidateQueries({ queryKey: queryKeys.investments })
              }
              leadingIcon={<RefreshCw className="size-4" />}
            >
              Atualizar dados
            </Button>
          }
        />

        {overviewQuery.isError ? (
          <Alert variant="danger" title="Não foi possível carregar os investimentos">
            {overviewQuery.error instanceof ApiError
              ? overviewQuery.error.message
              : 'Tente novamente em instantes.'}
          </Alert>
        ) : null}

        {overviewQuery.isLoading ? (
          <div className="space-y-4" role="status" aria-live="polite">
            <span className="sr-only">Carregando investimentos…</span>
            <Skeleton className="h-40 rounded-panel" />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-28 rounded-card" />
              ))}
            </div>
          </div>
        ) : null}

        {overview ? (
          <Tabs value={tab} onValueChange={selectTab}>
            <TabList label="Seções de investimentos">
              <Tab value="returns">Rendimento</Tab>
              <Tab value="summary">Resumo</Tab>
              <Tab value="positions">Posições</Tab>
              <Tab value="contributions">Aportes</Tab>
              <Tab value="income">Proventos</Tab>
            </TabList>

            <TabPanel value="returns">
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <MonthStepper month={month} onChange={setMonth} />
                  <p className="text-caption text-ink-muted">
                    Mês civil de referência do rendimento.
                  </p>
                </div>
                {suggestionsQuery.data ? (
                  <InvestmentPerimeterSuggestions
                    suggestions={suggestionsQuery.data}
                    connectionNames={connectionNames}
                    onConfirmed={confirmPerimeter}
                  />
                ) : null}
                {returnsQuery.isLoading ? (
                  <p role="status" className="text-body-sm text-ink-muted">
                    Carregando rendimento…
                  </p>
                ) : null}
                {returnsQuery.isError ? (
                  <Alert variant="danger" title="Rendimento indisponível">
                    {returnsQuery.error instanceof ApiError
                      ? returnsQuery.error.message
                      : 'Não foi possível carregar o rendimento do mês.'}
                  </Alert>
                ) : null}
                {returnsQuery.data ? (
                  <InvestmentReturnSection
                    returns={returnsQuery.data}
                    assetClass={returnAssetClass}
                    onAssetClassChange={setReturnAssetClass}
                    onChanged={invalidate}
                    classes={[
                      ...new Set([
                        ...(overview.allocation ?? []).map((item) => item.assetClass),
                        ...Object.keys(ASSET_CLASS_LABELS),
                      ]),
                    ]}
                    coverage={overview.coverage}
                    connectionNames={connectionNames}
                  />
                ) : null}
              </div>
            </TabPanel>

            <TabPanel value="summary">
              <div className="space-y-6">
                <InvestmentSummary overview={overview} />
                <section aria-labelledby="investment-allocation-heading" className="space-y-3">
                  <h2
                    id="investment-allocation-heading"
                    className="text-section-title font-semibold text-ink"
                  >
                    Alocação
                  </h2>
                  <InvestmentAllocation
                    allocation={overview.allocation}
                    providerValue={overview.providerValue}
                    totalValue={overview.totalValue}
                    holdings={activeHoldingsQuery.data?.items ?? []}
                    holdingsLoading={activeHoldingsQuery.isLoading}
                    holdingsError={activeHoldingsQuery.isError}
                    onOpenHolding={setOpenHolding}
                  />
                </section>
                <InvestmentHistorySection />
                <InvestmentCoverage sources={overview.coverage} connectionNames={connectionNames} />
              </div>
            </TabPanel>

            <TabPanel value="positions">
              <section aria-labelledby="investment-holdings-heading" className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="investment-holdings-heading"
                      className="text-section-title font-semibold text-ink"
                    >
                      Posições importadas
                    </h2>
                    <p className="text-caption text-ink-muted">
                      {plural(overview.activeCount, 'ativa', 'ativas')},{' '}
                      {plural(overview.closedCount, 'encerrada', 'encerradas')},{' '}
                      {plural(overview.unavailableCount, 'indisponível', 'indisponíveis')}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex min-w-52 flex-col gap-1 text-caption font-medium text-ink-muted">
                      Buscar
                      <span className="relative block">
                        <Search
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
                        />
                        <Input
                          type="search"
                          value={search}
                          onChange={(event) => {
                            setSearch(event.target.value)
                            setVisibleCount(12)
                          }}
                          placeholder="Nome, código ou ISIN"
                          className="pl-9"
                        />
                      </span>
                    </label>
                    <label className="flex flex-col gap-1 text-caption font-medium text-ink-muted">
                      Situação
                      <Select
                        value={status}
                        onChange={(event) => {
                          setStatus(event.target.value)
                          setVisibleCount(12)
                        }}
                        className="min-w-32"
                      >
                        {STATUS_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </Select>
                    </label>
                    <label className="flex flex-col gap-1 text-caption font-medium text-ink-muted">
                      Classe
                      <Select
                        value={assetClass}
                        onChange={(event) => {
                          setAssetClass(event.target.value)
                          setVisibleCount(12)
                        }}
                        className="min-w-36"
                      >
                        <option value="">Todas</option>
                        {Object.entries(ASSET_CLASS_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </label>
                  </div>
                </div>

                {holdingsQuery.isLoading ? (
                  <p role="status" className="text-body-sm text-ink-muted">
                    Carregando posições…
                  </p>
                ) : null}
                {holdingsQuery.isError ? (
                  <Alert variant="danger" title="Posições indisponíveis">
                    Não foi possível carregar as posições importadas.
                  </Alert>
                ) : null}
                {holdingsQuery.isSuccess ? (
                  <>
                    <p role="status" className="text-caption text-ink-muted">
                      {plural(filteredHoldings.length, 'posição', 'posições')} no filtro
                      {searchTerm ? ' e na busca local' : ''}.
                    </p>
                    <InvestmentHoldings items={visibleHoldings} onOpen={setOpenHolding} />
                    {visibleCount < filteredHoldings.length ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setVisibleCount((count) => count + 12)}
                      >
                        Mostrar mais posições
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </section>
            </TabPanel>

            <TabPanel value="contributions">
              <section className="space-y-4">
                <div className="flex flex-wrap gap-1" aria-label="Período do relatório de aportes">
                  {CONTRIBUTION_RANGES.map((option) => (
                    <Button
                      key={option.months}
                      type="button"
                      size="sm"
                      variant={contributionMonths === option.months ? 'primary' : 'secondary'}
                      aria-pressed={contributionMonths === option.months}
                      onClick={() => setContributionMonths(option.months)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
                {contributionsQuery.isLoading ? (
                  <p role="status" className="text-body-sm text-ink-muted">
                    Carregando aportes…
                  </p>
                ) : null}
                {contributionsQuery.isError ? (
                  <Alert variant="danger" title="Aportes indisponíveis">
                    Não foi possível carregar os aportes do período.
                  </Alert>
                ) : null}
                {contributionsQuery.data ? (
                  <InvestmentContributionsSection contributions={contributionsQuery.data} />
                ) : null}
              </section>
            </TabPanel>

            <TabPanel value="income">
              <section aria-labelledby="investment-income-heading" className="space-y-4">
                <h2 id="investment-income-heading" className="sr-only">
                  Proventos
                </h2>
                {incomeQuery.isLoading ? (
                  <p role="status" className="text-body-sm text-ink-muted">
                    Carregando proventos…
                  </p>
                ) : null}
                {incomeQuery.isError ? (
                  <Alert variant="danger" title="Proventos indisponíveis">
                    Não foi possível carregar os proventos.
                  </Alert>
                ) : null}
                {incomeQuery.data ? (
                  <InvestmentIncomeSection
                    income={incomeQuery.data}
                    onCreate={() => setIncomeForm('new')}
                    onEdit={(item) => setIncomeForm(item)}
                    onChanged={invalidate}
                  />
                ) : null}
              </section>
            </TabPanel>
          </Tabs>
        ) : null}

        <InvestmentHoldingDrawer
          holding={openHolding}
          open={Boolean(openHolding)}
          onClose={() => setOpenHolding(null)}
          onChanged={invalidate}
        />

        <Drawer
          open={incomeForm !== null}
          onClose={() => setIncomeForm(null)}
          title={incomeForm === 'new' ? 'Registrar provento manual' : 'Editar provento manual'}
          width="md"
        >
          {incomeForm ? (
            <InvestmentIncomeForm
              holdings={activeHoldingsQuery.data?.items ?? []}
              initial={incomeForm === 'new' ? undefined : incomeForm}
              onSaved={() => {
                setIncomeForm(null)
                invalidate()
              }}
              onCancel={() => setIncomeForm(null)}
              embedded
            />
          ) : null}
        </Drawer>
      </div>
    </ValueVisibilityProvider>
  )
}
