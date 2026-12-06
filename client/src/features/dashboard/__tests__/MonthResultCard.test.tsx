import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { DashboardSummary } from '@/features/dashboard/api'
import { MonthResultCard } from '@/features/dashboard/components/MonthResultCard'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { renderWithProviders } from '@/test/render'

function summary(overrides: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    periodResult: '407.00',
    currentBalance: '1100.00',
    income: '3000.00',
    expenses: '2593.00',
    cardOutstandingBalance: '310.00',
    balanceQuality: {
      coverageState: 'COMPLETE',
      coverageReason: null,
      connectionCount: 1,
      completeCount: 1,
      partialCount: 0,
      unknownCount: 0,
      errorCount: 0,
      actionRequiredCount: 0,
      temporaryErrorCount: 0,
      manualAccountCount: 0,
      freshnessState: 'CURRENT',
      freshnessReason: null,
    },
    expenseQuality: {
      coverage: 'COMPLETE',
      freshness: 'CURRENT',
      reason: null,
      sourceCount: 1,
    },
    nextInvoice: null,
    openInvoices: [],
    ...overrides,
  } as DashboardSummary
}

function renderCard(
  overrides: Partial<DashboardSummary> = {},
  emptyState: 'none' | 'confirmed' | 'failed' | 'checking' = 'none',
) {
  return renderWithProviders(
    <ValueVisibilityProvider namespace="month-result-test">
      <MonthResultCard
        summary={summary(overrides)}
        month="2026-11"
        mode="month"
        emptyState={emptyState}
        onRetryEmptyProof={() => undefined}
      />
    </ValueVisibilityProvider>,
  )
}

describe('MonthResultCard', () => {
  it('mostra o veredito antes de Entrou, Saiu e Sobrou', () => {
    renderCard()
    expect(screen.getByRole('heading', { level: 2, name: 'Resultado do mês' })).toBeVisible()
    expect(screen.getByText('Em novembro sobraram R$ 407,00')).toBeVisible()
    expect(screen.getByText('Entrou')).toBeVisible()
    expect(screen.getByText('Saiu')).toBeVisible()
    expect(screen.getByText('Sobrou')).toBeVisible()
  })

  it('mantém Entrou visível e explica Saiu/Sobrou quando a cobertura é desconhecida', () => {
    renderCard({
      expenseQuality: {
        coverage: 'UNKNOWN',
        freshness: 'UNKNOWN',
        reason: 'NO_PROVEN_COVERAGE',
        sourceCount: 0,
      },
    })
    expect(screen.getByText('Entrou')).toBeVisible()
    expect(screen.getAllByText('Indisponível')).toHaveLength(2)
    expect(screen.getByText(/Saiu e Sobrou dependem da cobertura/)).toBeVisible()
    expect(screen.getByRole('link', { name: 'Revisar conexões' })).toBeVisible()
  })

  it('oculta o sinal e os montantes quando a máscara está ativa', () => {
    window.localStorage.setItem('delta.dashboard.visibility.month-result-test', 'true')
    renderCard()
    expect(screen.getByText('Resultado do mês oculto')).toBeVisible()
    expect(screen.queryByText(/R\$\s*407,00/)).not.toBeInTheDocument()
  })

  it('não afirma vazio enquanto a prova está pendente e oferece retentativa em falha', () => {
    const { rerender } = renderCard({}, 'checking')
    expect(screen.getByText('Conferindo se houve movimentações…')).toBeVisible()
    rerender(
      <ValueVisibilityProvider namespace="month-result-test">
        <MonthResultCard
          summary={summary()}
          month="2026-11"
          mode="month"
          emptyState="failed"
          onRetryEmptyProof={() => undefined}
        />
      </ValueVisibilityProvider>,
    )
    expect(screen.getByText(/Não foi possível confirmar/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeVisible()
    expect(screen.queryByText(/Em novembro sobraram/)).not.toBeInTheDocument()
  })
})
