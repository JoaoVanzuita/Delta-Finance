import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DashboardHero } from '@/features/dashboard/components/DashboardHero'
import type { DashboardSummary } from '@/features/dashboard/api'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { renderWithProviders } from '@/test/render'

const BASE_QUALITY: DashboardSummary['balanceQuality'] = {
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
}

function summary(overrides: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    periodStart: '2026-10-01',
    periodEnd: '2026-10-31',
    periodResult: '390.00',
    currentBalance: '1100.00',
    currentBalanceReferenceAt: '2026-10-23T12:00:00Z',
    income: '1000.00',
    expenses: '610.00',
    pendingCount: 0,
    pendingIncome: '0.00',
    pendingExpenses: '0.00',
    pendingInternalMatches: 0,
    lastSuccessfulSyncAt: '2026-10-23T12:00:00Z',
    cardOutstandingBalance: '310.00',
    investmentContributions: '53473.17',
    investmentWithdrawals: '0.00',
    netInvestmentContributions: '53473.17',
    investmentTrackingAvailable: true,
    balanceQuality: BASE_QUALITY,
    nextInvoice: null,
    openInvoices: [],
    ...overrides,
  }
}

function renderHero(
  overrides: Partial<DashboardSummary> = {},
  accountFiltered = false,
  emptyPeriod = false,
  noEligibleBalanceAccounts = false,
) {
  return renderWithProviders(
    <ValueVisibilityProvider namespace="hero-test">
      <DashboardHero
        summary={summary(overrides)}
        periodLabel="01/10/2026 a 31/10/2026"
        accountFiltered={accountFiltered}
        emptyPeriod={emptyPeriod}
        noEligibleBalanceAccounts={noEligibleBalanceAccounts}
      />
    </ValueVisibilityProvider>,
    { route: '/dashboard' },
  )
}

describe('DashboardHero', () => {
  it('usa saldo como âncora e compõe o resultado sem cards aninhados', () => {
    renderHero()

    const hero = screen
      .getByRole('heading', { level: 2, name: 'Saldo em contas' })
      .closest('section') as HTMLElement
    expect(hero).toHaveAttribute('data-dashboard-block', 'hero')
    expect(within(hero).getByText(/R\$\s*1\.100,00/)).toBeVisible()
    expect(within(hero).getByText(/R\$\s*390,00/)).toBeVisible()
    expect(within(hero).getAllByRole('definition').length).toBeGreaterThanOrEqual(3)
    expect(hero.querySelectorAll('article')).toHaveLength(0)
    expect(within(hero).getByText(/Resultado do período/)).toBeVisible()
  })

  it('deixa o recorte de conta explícito no rótulo do saldo', () => {
    renderHero({}, true)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Saldo em contas selecionadas' }),
    ).toBeVisible()
  })

  it('mantém referência e frescor juntos (VIS-004) e cobertura separada', () => {
    renderHero({
      balanceQuality: {
        ...BASE_QUALITY,
        coverageState: 'PARTIAL',
        coverageReason: 'COVERAGE_PARTIAL',
        partialCount: 1,
        completeCount: 0,
        freshnessState: 'POSSIBLY_OUTDATED',
        freshnessReason: 'REFERENCE_STALE',
      },
    })

    const referenceLine = screen.getByText(/Referência dos saldos/).closest('p')
    expect(referenceLine).not.toBeNull()
    expect(within(referenceLine as HTMLElement).getByText('Desatualizado')).toBeVisible()
    expect(screen.getByText('Cobertura parcial')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Revisar cobertura' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Verificar dados na origem' })).toBeVisible()
    expect(screen.queryByText(/estados independentes/)).not.toBeInTheDocument()
    expect(screen.queryByText(/saldo total/i)).not.toBeInTheDocument()
  })

  it('mostra cobertura desconhecida sem chamar o saldo de total', () => {
    renderHero({
      balanceQuality: {
        ...BASE_QUALITY,
        coverageState: 'UNKNOWN',
        coverageReason: 'COVERAGE_UNKNOWN',
        completeCount: 0,
        unknownCount: 1,
        freshnessState: 'UNKNOWN',
        freshnessReason: 'REFERENCE_MISSING',
      },
    })

    expect(screen.getByText('Cobertura desconhecida')).toBeVisible()
    expect(screen.getByText('Atualização do banco não confirmada')).toBeVisible()
    expect(screen.queryByText(/saldo total/i)).not.toBeInTheDocument()
  })

  it('não exibe valores de investimento, patrimônio ou metas na primeira dobra', () => {
    renderHero()
    expect(screen.queryByText(/53\.473,17/)).not.toBeInTheDocument()
    expect(screen.queryByText('Aportes no período')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ver aportes' })).not.toBeInTheDocument()
  })

  it('não exibe R$ 0,00 quando não há conta de caixa elegível', () => {
    renderHero({ currentBalance: '0.00' }, false, false, true)
    expect(screen.getByText('Nenhuma conta ativa em BRL atende ao filtro')).toBeVisible()
    expect(screen.queryByText('R$ 0,00')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Criar conta manual' })).toHaveAttribute(
      'href',
      '/accounts/new',
    )
  })

  it('não exibe R$ 0,00 artificial quando o período está vazio', () => {
    renderHero(
      {
        income: '0.00',
        expenses: '0.00',
        periodResult: '0.00',
      },
      false,
      true,
    )
    expect(screen.getByText('Sem movimentações no período.', { exact: false })).toBeVisible()
  })
})
