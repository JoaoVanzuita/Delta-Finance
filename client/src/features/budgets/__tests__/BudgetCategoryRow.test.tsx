import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { BudgetGroup } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

import { BudgetCategoryRow } from '../components/BudgetCategoryRow'

const EXCEEDED: BudgetGroup = {
  scope: 'CATEGORY',
  categoryId: 'cat-food',
  categoryName: 'Alimentação',
  canSetLimit: true,
  limitVersion: 2,
  limitWriteToken: 'token',
  spent: '410.00',
  limit: '400.00',
  remaining: '-10.00',
  percentage: '102.5',
  band: 'EXCEEDED',
  excludedCount: 1,
}

describe('BudgetCategoryRow', () => {
  it('mostra gasto, limite, excesso e uma ocorrência de lançamento fora do gasto', () => {
    renderWithProviders(<BudgetCategoryRow group={EXCEEDED} month="2026-11" onEdit={vi.fn()} />)

    expect(screen.getByText('Gasto R$ 410,00 · Limite R$ 400,00')).toBeInTheDocument()
    expect(screen.getByText('102,5% do limite')).toBeInTheDocument()
    expect(screen.getByText('Acima do limite R$ 10,00')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver lançamentos de Alimentação' })).toHaveAttribute(
      'href',
      '/transactions?month=2026-11&categoryId=cat-food',
    )
    expect(
      screen.getByRole('link', { name: '1 lançamento fora do gasto de Alimentação' }),
    ).toHaveAttribute(
      'href',
      '/transactions?month=2026-11&categoryId=cat-food&excludedFromAnalysis=true',
    )
    expect(screen.queryByText('Limite ultrapassado')).not.toBeInTheDocument()
    expect(screen.queryByText('% das despesas')).not.toBeInTheDocument()
  })

  it('sem limite usa a ação Definir limite e não inventa percentual', async () => {
    const onEdit = vi.fn()
    renderWithProviders(
      <BudgetCategoryRow
        group={{
          ...EXCEEDED,
          limitVersion: null,
          limitWriteToken: null,
          spent: '80.00',
          limit: null,
          remaining: null,
          percentage: null,
          band: null,
          excludedCount: 0,
        }}
        month="2026-11"
        onEdit={onEdit}
      />,
    )

    expect(screen.getByText('Gasto R$ 80,00')).toBeInTheDocument()
    expect(screen.queryByText(/0%/)).not.toBeInTheDocument()
    expect(screen.queryByText('Restante')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Definir limite de Alimentação' }))
    expect(onEdit).toHaveBeenCalledTimes(1)
  })
})
