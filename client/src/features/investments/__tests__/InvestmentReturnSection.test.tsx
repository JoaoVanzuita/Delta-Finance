import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { InvestmentReturnSection } from '@/features/investments/components/InvestmentReturnSection'
import type { InvestmentReturnSeries } from '@/lib/api/finance'
import { RETURN_SERIES, stubInvestmentsApi } from '@/test/investmentsApiStub'
import { renderWithProviders } from '@/test/render'

function renderSection(overrides: Partial<InvestmentReturnSeries> = {}, onChanged = vi.fn()) {
  const returns: InvestmentReturnSeries = { ...RETURN_SERIES, ...overrides }
  renderWithProviders(
    <InvestmentReturnSection
      returns={returns}
      assetClass=""
      onAssetClassChange={vi.fn()}
      onChanged={onChanged}
      coverage={[]}
    />,
  )
  return { onChanged }
}

describe('rendimento dos investimentos', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    window.localStorage.clear()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('mostra ganho, taxa de duas casas e a decomposição do último mês', async () => {
    stubInvestmentsApi()
    renderSection()

    const summary = await screen.findByRole('region', { name: 'Rendimento do mês' })
    expect(within(summary).getAllByText('R$ 400,00').length).toBeGreaterThanOrEqual(2)
    expect(within(summary).getByText('0,80% no mês')).toBeInTheDocument()
    expect(within(summary).getAllByText('R$ 0,00').length).toBeGreaterThanOrEqual(1)
    expect(within(summary).getByText('Sem referência pessoal cadastrada.')).toBeInTheDocument()
    // O aplicado no mês chegou em Rendimento no lugar da aba Aportes removida na F21.
    expect(within(summary).getByText('Aplicado no mês')).toBeInTheDocument()
    expect(within(summary).getByText(/Aplicações menos resgates/)).toBeInTheDocument()
  })

  it('mantém tabela acessível equivalente ao gráfico', async () => {
    stubInvestmentsApi()
    renderSection()

    expect(await screen.findByRole('img', { name: /Ganho mensal:.*2026-09/ })).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Rendimento por mês' })
    expect(within(table).getByText('2026-09')).toBeInTheDocument()
    expect(within(table).getByText('2026-11')).toBeInTheDocument()
    expect(within(table).getAllByText('Completo').length).toBeGreaterThan(0)
    expect(within(table).getByText('Parcial')).toBeInTheDocument()
  })

  it('mostra os motivos de cobertura por mês', async () => {
    stubInvestmentsApi()
    renderSection()

    const coverage = await screen.findByRole('region', { name: 'Cobertura do rendimento' })
    expect(
      within(coverage).getByText(/Posição em moeda diferente de BRL ficou fora do cálculo/),
    ).toBeInTheDocument()
  })

  it('mascara valores, tabela e descrições acessíveis', async () => {
    window.localStorage.setItem('delta.dashboard.visibility.teste', 'true')
    stubInvestmentsApi()
    const returns: InvestmentReturnSeries = { ...RETURN_SERIES }
    renderWithProviders(
      <ValueVisibilityProvider namespace="teste">
        <InvestmentReturnSection
          returns={returns}
          assetClass=""
          onAssetClassChange={vi.fn()}
          onChanged={vi.fn()}
        />
      </ValueVisibilityProvider>,
    )

    const summary = await screen.findByRole('region', { name: 'Rendimento do mês' })
    expect(within(summary).getAllByText('R$ ••••').length).toBeGreaterThan(0)
    const table = screen.getByRole('table', { name: 'Rendimento por mês' })
    expect(within(table).getAllByText('R$ ••••').length).toBeGreaterThan(0)
    expect(within(table).getAllByText('Valor oculto').length).toBeGreaterThan(0)
  })

  it('salva a referência pessoal e reaproveita os campos normalizados', async () => {
    const stub = stubInvestmentsApi()
    const onChanged = vi.fn()
    renderSection({}, onChanged)
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Rótulo'), 'Cofrinho')
    await user.type(screen.getByLabelText('Taxa mensal (% a.m.)'), '0,80')
    await user.click(screen.getByRole('button', { name: 'Salvar referência' }))

    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    const call = stub.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(call).toBeDefined()
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      referenceLabel: 'Cofrinho',
      referenceMonthlyRate: '0,80',
    })
  })

  it('exibe diferença de 0,00 p.p. com referência igual à taxa', async () => {
    stubInvestmentsApi()
    const returns: InvestmentReturnSeries = {
      ...RETURN_SERIES,
      preference: { referenceLabel: 'Cofrinho', referenceMonthlyRate: '0.800000' },
      months: RETURN_SERIES.months.map((month) => ({
        ...month,
        reference: '0.800000',
        differencePp: month.rate == null ? null : (Number(month.rate) - 0.8).toFixed(6),
      })),
    }
    renderSection(returns)

    const summary = await screen.findByRole('region', { name: 'Rendimento do mês' })
    expect(within(summary).getByText(/0,00 p\.p\. vs\. referência/)).toBeInTheDocument()
  })

  it('exibe diferença de −0,20 p.p. quando a referência é 1,00%', async () => {
    stubInvestmentsApi()
    const returns: InvestmentReturnSeries = {
      ...RETURN_SERIES,
      preference: { referenceLabel: 'Cofrinho', referenceMonthlyRate: '1.000000' },
      months: RETURN_SERIES.months.map((month) => ({
        ...month,
        reference: '1.000000',
        differencePp: month.rate == null ? null : (Number(month.rate) - 1).toFixed(6),
      })),
    }
    renderSection(returns)

    const summary = await screen.findByRole('region', { name: 'Rendimento do mês' })
    expect(within(summary).getByText(/−0,20 p\.p\. vs\. referência/)).toBeInTheDocument()
  })

  it('mostra referência zero como valor conhecido', async () => {
    stubInvestmentsApi()
    const returns: InvestmentReturnSeries = {
      ...RETURN_SERIES,
      preference: { referenceLabel: 'Zero', referenceMonthlyRate: '0.000000' },
      months: RETURN_SERIES.months.map((month) => ({
        ...month,
        reference: '0.000000',
        differencePp: month.rate,
      })),
    }
    renderSection(returns)

    const preferenceForm = await screen.findByRole('region', { name: 'Sua referência mensal' })
    expect(within(preferenceForm).getByLabelText('Rótulo')).toHaveValue('Zero')
    expect(within(preferenceForm).getByLabelText('Taxa mensal (% a.m.)')).toHaveValue('0.000000')
  })
})
