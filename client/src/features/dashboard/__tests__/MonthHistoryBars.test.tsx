import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { DashboardBucket } from '@/features/dashboard/api'
import { MonthHistoryBars } from '@/features/dashboard/components/MonthHistoryBars'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { renderWithProviders } from '@/test/render'

const BUCKETS: DashboardBucket[] = [
  {
    label: 'jun/2026',
    start: '2026-06-01',
    end: '2026-07-01',
    income: '0.00',
    expenses: '120.00',
    result: '-120.00',
    expenseCoverage: 'COMPLETE',
  },
  {
    label: 'jul/2026',
    start: '2026-07-01',
    end: '2026-08-01',
    income: '900.00',
    expenses: '900.00',
    result: '0.00',
    expenseCoverage: 'COMPLETE',
  },
  {
    label: 'ago/2026',
    start: '2026-08-01',
    end: '2026-09-01',
    income: '1000.00',
    expenses: '500.00',
    result: '500.00',
    expenseCoverage: 'PARTIAL',
  },
  {
    label: 'set/2026',
    start: '2026-09-01',
    end: '2026-10-01',
    income: '1000.00',
    expenses: '400.00',
    result: '600.00',
    expenseCoverage: 'COMPLETE',
  },
  {
    label: 'out/2026',
    start: '2026-10-01',
    end: '2026-11-01',
    income: '1000.00',
    expenses: '1100.00',
    result: '-100.00',
    expenseCoverage: 'COMPLETE',
  },
  {
    label: 'nov/2026',
    start: '2026-11-01',
    end: '2026-12-01',
    income: '3000.00',
    expenses: '2593.00',
    result: '407.00',
    expenseCoverage: 'UNKNOWN',
  },
]

function renderBars(onSelectMonth = vi.fn()) {
  renderWithProviders(
    <ValueVisibilityProvider namespace="month-history-test">
      <MonthHistoryBars buckets={BUCKETS} selectedMonth="2026-11" onSelectMonth={onSelectMonth} />
    </ValueVisibilityProvider>,
  )
  return onSelectMonth
}

describe('MonthHistoryBars', () => {
  it('mostra seis meses, seleciona o ativo e abre outro mês pelo teclado', async () => {
    const onSelect = renderBars()
    expect(screen.getByRole('list', { name: 'Resultado dos últimos seis meses' })).toBeVisible()
    expect(screen.getByRole('button', { name: /novembro de 2026/ })).toHaveAttribute(
      'aria-current',
      'date',
    )
    const august = screen.getByRole('button', { name: /agosto de 2026/ })
    expect(august).toHaveAccessibleName(/sobrou/)
    await userEvent.tab()
    august.focus()
    await userEvent.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledWith('2026-08')
  })

  it('identifica déficit, equilíbrio e indisponibilidade sem depender da cor', () => {
    renderBars()
    expect(screen.getByRole('button', { name: /junho de 2026.*faltou/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /julho de 2026.*equilíbrio/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /novembro de 2026.*indisponível/ })).toBeVisible()
  })

  it('não desenha escala monetária com a máscara ativa', () => {
    window.localStorage.setItem('delta.dashboard.visibility.month-history-test', 'true')
    renderBars()
    expect(screen.getByRole('button', { name: /novembro de 2026: valor oculto/ })).toBeVisible()
  })

  it('mantém o resultado visível quando só o histórico falha', () => {
    renderWithProviders(
      <ValueVisibilityProvider namespace="month-history-error-test">
        <MonthHistoryBars
          buckets={[]}
          selectedMonth="2026-11"
          onSelectMonth={() => undefined}
          isError
          onRetry={() => undefined}
        />
      </ValueVisibilityProvider>,
    )
    expect(screen.getByText('Histórico indisponível')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeVisible()
  })
})
