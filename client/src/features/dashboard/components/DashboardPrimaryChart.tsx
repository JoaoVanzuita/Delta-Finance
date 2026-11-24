import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/tabs'
import type { DashboardBucket, DashboardCategory } from '@/features/dashboard/api'

import { CategoryChart, type CategoryDirection } from './CategoryChart'
import { DashboardPartialError } from './DashboardStates'
import { TimeSeriesChart } from './TimeSeriesChart'

export type ChartView = 'evolution' | 'expense' | 'income'

interface QueryState {
  readonly isLoading: boolean
  readonly isError: boolean
  readonly onRetry: () => void
}

interface DashboardPrimaryChartProps {
  readonly view: ChartView
  readonly onViewChange: (view: ChartView) => void
  readonly buckets: readonly DashboardBucket[]
  readonly categories: readonly DashboardCategory[]
  readonly incomeCategories: readonly DashboardCategory[]
  readonly selectedCategoryId?: string
  readonly selectedStart?: string
  readonly timeseries: QueryState
  readonly expenseCategories: QueryState
  readonly incomeCategoriesState: QueryState
  readonly onDrillDownBucket: (bucket: DashboardBucket) => void
  readonly onDrillDownCategory: (category: DashboardCategory, direction: CategoryDirection) => void
  readonly onShowAllCategories: (direction: CategoryDirection) => void
}

function LoadingLine({ children }: { readonly children: string }) {
  return (
    <p role="status" className="text-body-sm text-ink-muted">
      {children}
    </p>
  )
}

/**
 * Um único gráfico principal por vez.
 *
 * Apenas o painel ativo é montado; trocar de aba não monta os demais gráficos e usa o cache das
 * query keys existentes. Categorias não repetem o total do hero.
 */
export function DashboardPrimaryChart({
  view,
  onViewChange,
  buckets,
  categories,
  incomeCategories,
  selectedCategoryId,
  selectedStart,
  timeseries,
  expenseCategories,
  incomeCategoriesState,
  onDrillDownBucket,
  onDrillDownCategory,
  onShowAllCategories,
}: DashboardPrimaryChartProps) {
  return (
    <Tabs value={view} onValueChange={(value) => onViewChange(value as ChartView)}>
      <TabList label="Visualização do gráfico principal">
        <Tab value="evolution">Evolução</Tab>
        <Tab value="expense">Despesas</Tab>
        <Tab value="income">Receitas</Tab>
      </TabList>

      {view === 'evolution' ? (
        <TabPanel value="evolution">
          {timeseries.isLoading ? <LoadingLine>Carregando evolução temporal…</LoadingLine> : null}
          {timeseries.isError ? (
            <DashboardPartialError
              title="Evolução temporal indisponível"
              message="O saldo e o resultado continuam válidos. Tente carregar a série novamente."
              onRetry={timeseries.onRetry}
            />
          ) : null}
          {!timeseries.isLoading && !timeseries.isError ? (
            <TimeSeriesChart
              buckets={buckets}
              selectedStart={selectedStart}
              onDrillDown={onDrillDownBucket}
            />
          ) : null}
        </TabPanel>
      ) : null}

      {view === 'expense' ? (
        <TabPanel value="expense">
          {expenseCategories.isLoading ? <LoadingLine>Carregando categorias…</LoadingLine> : null}
          {expenseCategories.isError ? (
            <DashboardPartialError
              title="Distribuição de despesas indisponível"
              message="O total de despesas continua válido. Tente carregar a distribuição novamente."
              onRetry={expenseCategories.onRetry}
            />
          ) : null}
          {!expenseCategories.isLoading && !expenseCategories.isError ? (
            <CategoryChart
              categories={categories}
              direction="EXPENSE"
              selectedCategoryId={selectedCategoryId}
              onDrillDown={(category) => onDrillDownCategory(category, 'EXPENSE')}
              onShowAll={() => onShowAllCategories('EXPENSE')}
            />
          ) : null}
        </TabPanel>
      ) : null}

      {view === 'income' ? (
        <TabPanel value="income">
          {incomeCategoriesState.isLoading ? <LoadingLine>Carregando receitas…</LoadingLine> : null}
          {incomeCategoriesState.isError ? (
            <DashboardPartialError
              title="Distribuição de receitas indisponível"
              message="O total de receitas continua válido. Tente carregar a distribuição novamente."
              onRetry={incomeCategoriesState.onRetry}
            />
          ) : null}
          {!incomeCategoriesState.isLoading && !incomeCategoriesState.isError ? (
            <CategoryChart
              categories={incomeCategories}
              direction="INCOME"
              selectedCategoryId={selectedCategoryId}
              onDrillDown={(category) => onDrillDownCategory(category, 'INCOME')}
              onShowAll={() => onShowAllCategories('INCOME')}
            />
          ) : null}
        </TabPanel>
      ) : null}
    </Tabs>
  )
}
