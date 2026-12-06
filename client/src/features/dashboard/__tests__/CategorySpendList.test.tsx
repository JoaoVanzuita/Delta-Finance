import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { DashboardCategory, DashboardFilters } from '@/features/dashboard/api'
import { CategorySpendList } from '@/features/dashboard/components/CategorySpendList'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { renderWithProviders } from '@/test/render'

const CATEGORIES: DashboardCategory[] = [
  { categoryId: 'cat-food', categoryName: 'Alimentação', amount: '500.00', transactionCount: 3 },
  {
    categoryId: '00000000-0000-0000-0000-000000000000',
    categoryName: 'Sem categoria',
    amount: '300.00',
    transactionCount: 2,
  },
  {
    categoryId: '00000000-0000-0000-0000-00000000ca7d',
    categoryName: 'Cartão sem detalhamento',
    amount: '300.00',
    transactionCount: 1,
  },
]

function renderList(filters: DashboardFilters = {}, onOpenMultiAccount = vi.fn()) {
  renderWithProviders(
    <ValueVisibilityProvider namespace="category-list-test">
      <CategorySpendList
        categories={CATEGORIES}
        month="2026-11"
        monthly
        periodStart="2026-11-01"
        periodEnd="2026-11-30"
        filters={filters}
        coverage="COMPLETE"
        onOpenMultiAccount={onOpenMultiAccount}
      />
    </ValueVisibilityProvider>,
  )
  return onOpenMultiAccount
}

describe('CategorySpendList', () => {
  it('ordena, formata e leva cada categoria ao recorte da lista', () => {
    renderList()
    const links = screen.getAllByRole('link')
    expect(links[0]).toHaveAttribute('href', '/transactions?month=2026-11&categoryId=cat-food')
    expect(screen.getByRole('link', { name: /Sem categoria/ })).toHaveAttribute(
      'href',
      '/transactions?month=2026-11&uncategorized=true',
    )
    expect(screen.getByRole('link', { name: /Cartão sem detalhamento/ })).toHaveAttribute(
      'href',
      '/transactions?month=2026-11&categoryId=00000000-0000-0000-0000-00000000ca7d',
    )
    expect(screen.getByText('Fatura do banco sem compras individuais para listar.')).toBeVisible()
    expect(screen.getByRole('link', { name: /Ver transações do mês/ })).toBeVisible()
  })

  it('preserva uma conta e os filtros compatíveis', () => {
    renderList({ accountIds: ['acc-1'], type: 'DEBIT', origin: 'MANUAL', minAmount: '10.00' })
    expect(screen.getByRole('link', { name: /Alimentação/ })).toHaveAttribute(
      'href',
      '/transactions?month=2026-11&categoryId=cat-food&accountId=acc-1&type=DEBIT&origin=MANUAL&minAmount=10.00',
    )
  })

  it('abre o detalhe local identificado quando há várias contas', async () => {
    const onOpen = renderList({ accountIds: ['acc-1', 'acc-2'] })
    await userEvent.click(screen.getByRole('button', { name: /Alimentação/ }))
    expect(onOpen).toHaveBeenCalledWith(CATEGORIES[0])
  })

  it('explica o vazio sem inventar gastos', () => {
    renderWithProviders(
      <ValueVisibilityProvider namespace="category-list-empty-test">
        <CategorySpendList
          categories={[]}
          month="2026-11"
          monthly
          periodStart="2026-11-01"
          periodEnd="2026-11-30"
          filters={{}}
          coverage="COMPLETE"
          onOpenMultiAccount={() => undefined}
        />
      </ValueVisibilityProvider>,
    )
    expect(screen.getByText(/Não há despesas por categoria/)).toBeVisible()
  })
})
