import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  budgetsApi,
  categoriesApi,
  goalsApi,
  recurringApi,
  type BudgetMonth,
} from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

import { BudgetsPage } from '../pages/BudgetsPage'

function month(monthValue: string, spent: string, limit: string | null): BudgetMonth {
  return {
    month: monthValue,
    periodStart: `${monthValue}-01`,
    periodEnd: `${monthValue}-28`,
    timeZone: 'America/Sao_Paulo',
    currency: 'BRL',
    general: {
      scope: 'GENERAL',
      categoryId: null,
      categoryName: 'Mês inteiro',
      canSetLimit: true,
      limitVersion: limit ? 1 : null,
      limitWriteToken: limit ? `token-${monthValue}` : null,
      spent,
      limit,
      remaining: limit ? String(Number(limit) - Number(spent)) : null,
      percentage: limit ? String((Number(spent) / Number(limit)) * 100) : null,
      band: limit ? 'NORMAL' : null,
      excludedCount: 0,
    },
    categories:
      monthValue === '2026-11'
        ? [
            {
              scope: 'UNCATEGORIZED',
              categoryId: null,
              categoryName: 'Sem categoria',
              canSetLimit: false,
              limitVersion: null,
              limitWriteToken: null,
              spent: '40.00',
              limit: null,
              remaining: null,
              percentage: null,
              band: null,
              excludedCount: null,
            },
          ]
        : [],
    quality: {
      coverage: 'COMPLETE',
      freshness: 'NOT_APPLICABLE',
      reason: null,
      sources: [],
    },
  }
}

describe('BudgetHistory', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(categoriesApi, 'categories').mockResolvedValue({ items: [] })
    vi.spyOn(recurringApi, 'rules').mockResolvedValue({ items: [], nextCursor: null })
    vi.spyOn(recurringApi, 'agenda').mockResolvedValue({
      items: [],
      nextCursor: null,
      today: '2026-11-10',
      zone: 'America/Sao_Paulo',
      generatedThrough: '2026-12-31',
      coverage: { complete: true, gapFrom: null, gapTo: null },
    })
    vi.spyOn(goalsApi, 'goals').mockResolvedValue({ items: [] })
    vi.spyOn(budgetsApi, 'month').mockImplementation((value) =>
      Promise.resolve({
        month:
          value === '2026-11'
            ? month('2026-11', '140.00', '250.00')
            : value === '2026-12'
              ? month('2026-12', '40.00', null)
              : month('2027-01', '90.00', null),
        revision: `rev-${value}`,
      }),
    )
  })

  it('troca mês no seletor e não reutiliza valores do mês anterior', async () => {
    const user = userEvent.setup()
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })

    expect(await screen.findByText('Ainda pode gastar')).toBeInTheDocument()
    expect(screen.getAllByText(/R\$\s*110,00/).length).toBeGreaterThan(0)
    expect(screen.getByText('Sem categoria')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Próximo mês/ }))

    await waitFor(() => expect(budgetsApi.month).toHaveBeenCalledWith('2026-12'))
    expect(await screen.findByText('Gasto no mês')).toBeInTheDocument()
    expect(screen.queryByText('Ainda pode gastar')).not.toBeInTheDocument()
    expect(screen.queryByText(/R\$\s*110,00/)).not.toBeInTheDocument()
  })

  it('ignora resposta atrasada de competência anterior', async () => {
    let resolveNovember: ((value: Awaited<ReturnType<typeof budgetsApi.month>>) => void) | undefined
    vi.spyOn(budgetsApi, 'month').mockImplementation((value) => {
      if (value === '2026-11') {
        return new Promise((resolve) => {
          resolveNovember = resolve
        })
      }
      return Promise.resolve({
        month: month('2027-01', '90.00', null),
        revision: 'rev-2027-01',
      })
    })
    renderWithProviders(<BudgetsPage />, { route: '/budgets?month=2026-11' })
    await waitFor(() => expect(budgetsApi.month).toHaveBeenCalledWith('2026-11'))

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Escolher mês/ }))
    await user.selectOptions(screen.getByLabelText('Mês'), '01')
    await user.clear(screen.getByLabelText('Ano'))
    await user.type(screen.getByLabelText('Ano'), '2027')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(await screen.findByText('Gasto no mês')).toBeInTheDocument()
    resolveNovember?.({
      month: month('2026-11', '140.00', '250.00'),
      revision: 'rev-2026-11',
    })
    await waitFor(() => expect(screen.queryByText('Ainda pode gastar')).not.toBeInTheDocument())
    expect(screen.getByText('Gasto no mês')).toBeInTheDocument()
  })
})
