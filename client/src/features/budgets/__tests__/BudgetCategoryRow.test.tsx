import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { BudgetGroup } from '@/lib/api/finance'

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
    render(
      <BudgetCategoryRow
        group={EXCEEDED}
        onEdit={vi.fn()}
        onOpenEntries={vi.fn()}
        onOpenExclusions={vi.fn()}
      />,
    )

    expect(screen.getByText('Gasto R$ 410,00 · Limite R$ 400,00')).toBeInTheDocument()
    expect(screen.getByText('102,5% do limite')).toBeInTheDocument()
    expect(screen.getByText('Acima do limite R$ 10,00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1 lançamento fora do gasto' })).toBeInTheDocument()
    expect(screen.queryByText('Limite ultrapassado')).not.toBeInTheDocument()
    expect(screen.queryByText('% das despesas')).not.toBeInTheDocument()
  })

  it('sem limite usa a ação Definir limite e não inventa percentual', async () => {
    const onEdit = vi.fn()
    render(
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
        onEdit={onEdit}
        onOpenEntries={vi.fn()}
        onOpenExclusions={vi.fn()}
      />,
    )

    expect(screen.getByText('Gasto R$ 80,00')).toBeInTheDocument()
    expect(screen.queryByText(/0%/)).not.toBeInTheDocument()
    expect(screen.queryByText('Restante')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Definir limite de Alimentação' }))
    expect(onEdit).toHaveBeenCalledTimes(1)
  })
})
