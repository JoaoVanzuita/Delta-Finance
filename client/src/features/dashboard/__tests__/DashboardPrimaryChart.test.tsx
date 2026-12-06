import { useState } from 'react'

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import {
  DashboardPrimaryChart,
  type ChartView,
} from '@/features/dashboard/components/DashboardPrimaryChart'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { renderWithProviders } from '@/test/render'

const BUCKETS = [
  {
    label: '03/10',
    start: '2026-10-03',
    end: '2026-10-04',
    income: '1000.00',
    expenses: '500.00',
    result: '500.00',
  },
]

const CATEGORIES = [
  { categoryId: 'cat-1', categoryName: 'Feira', amount: '200.00', transactionCount: 1 },
  { categoryId: 'cat-2', categoryName: 'Moradia', amount: '300.00', transactionCount: 1 },
]

const INCOME = [
  { categoryId: 'cat-3', categoryName: 'Salário', amount: '1000.00', transactionCount: 1 },
]

const OK = { isLoading: false, isError: false, onRetry: vi.fn() }

function Harness({
  initial = 'evolution' as ChartView,
  selectedStart,
}: {
  readonly initial?: ChartView
  readonly selectedStart?: string
}) {
  const [view, setView] = useState<ChartView>(initial)
  return (
    <ValueVisibilityProvider namespace="chart-test">
      <DashboardPrimaryChart
        view={view}
        onViewChange={setView}
        buckets={BUCKETS}
        categories={CATEGORIES}
        incomeCategories={INCOME}
        selectedStart={selectedStart}
        timeseries={OK}
        expenseCategories={OK}
        incomeCategoriesState={OK}
        onDrillDownBucket={vi.fn()}
        onDrillDownCategory={vi.fn()}
        onShowAllCategories={vi.fn()}
      />
    </ValueVisibilityProvider>
  )
}

function renderChart(initial: ChartView = 'evolution', selectedStart?: string) {
  return renderWithProviders(<Harness initial={initial} selectedStart={selectedStart} />, {
    route: '/dashboard',
  })
}

describe('DashboardPrimaryChart', () => {
  it('monta apenas o gráfico ativo, começando pela evolução', () => {
    renderChart()
    expect(
      screen.getByRole('img', { name: /Evolução de receitas, despesas, resultado/i }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Composição de/ })).not.toBeInTheDocument()
  })

  it('alterna para despesas e receitas sem montar dois gráficos ao mesmo tempo', async () => {
    const user = userEvent.setup()
    renderChart()

    await user.click(screen.getByRole('tab', { name: 'Despesas' }))
    expect(screen.getByRole('img', { name: /Composição de despesas/i })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Evolução de/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Receitas' }))
    expect(screen.getByRole('img', { name: /Composição de receitas/i })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Composição de despesas/i })).not.toBeInTheDocument()
  })

  it('preserva o bucket selecionado no drill de período', () => {
    renderChart('evolution', '2026-10-03')
    const row = screen.getByRole('row', { name: /03\/10/ })
    expect(row.className).toContain('bg-primary-soft')
  })

  it('não trunca nomes longos de categoria na lista do modal', () => {
    const longName = 'Assinaturas e serviços recorrentes de longa duração'
    renderWithProviders(
      <ValueVisibilityProvider namespace="chart-long-name-test">
        <DashboardPrimaryChart
          view="expense"
          onViewChange={vi.fn()}
          buckets={BUCKETS}
          categories={[
            {
              categoryId: 'cat-long',
              categoryName: longName,
              amount: '1234.56',
              transactionCount: 1,
            },
          ]}
          incomeCategories={INCOME}
          timeseries={OK}
          expenseCategories={OK}
          incomeCategoriesState={OK}
          onDrillDownBucket={vi.fn()}
          onDrillDownCategory={vi.fn()}
          onShowAllCategories={vi.fn()}
        />
      </ValueVisibilityProvider>,
      { route: '/dashboard' },
    )

    const name = screen
      .getAllByText(longName)
      .find((element) => element.className.includes('[overflow-wrap:anywhere]'))
    expect(name).toBeVisible()
    expect(name?.className).not.toContain('truncate')
  })

  it('não repete o total no donut nem no cabeçalho de categorias', async () => {
    const user = userEvent.setup()
    renderChart()

    await user.click(screen.getByRole('tab', { name: 'Despesas' }))
    expect(screen.queryByText(/Total de despesas no período/)).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Composição de despesas por categoria.' })).toBeVisible()
    expect(screen.getByRole('table', { name: /Despesas por categoria/i })).toBeInTheDocument()
  })

  it('mostra erro parcial específico da aba sem remover a navegação do gráfico', async () => {
    renderWithProviders(
      <ValueVisibilityProvider namespace="chart-test">
        <DashboardPrimaryChart
          view="expense"
          onViewChange={vi.fn()}
          buckets={BUCKETS}
          categories={CATEGORIES}
          incomeCategories={INCOME}
          timeseries={OK}
          expenseCategories={{ ...OK, isError: true }}
          incomeCategoriesState={OK}
          onDrillDownBucket={vi.fn()}
          onDrillDownCategory={vi.fn()}
          onShowAllCategories={vi.fn()}
        />
      </ValueVisibilityProvider>,
      { route: '/dashboard' },
    )

    expect(screen.getByText('Distribuição de despesas indisponível')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Despesas' })).toHaveAttribute('aria-selected', 'true')
  })
})
