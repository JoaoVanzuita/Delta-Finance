import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InvestmentsPage } from '@/features/investments/pages/InvestmentsPage'
import { INCOME, RETURN_SERIES, stubInvestmentsApi } from '@/test/investmentsApiStub'
import { renderWithProviders } from '@/test/render'

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/investments" element={<InvestmentsPage />} />
    </Routes>,
    { route: '/investments' },
  )
}

describe('investimentos v2', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('mostra o rendimento do mês em R$ e %, sem abas nem taxa de referência', async () => {
    stubInvestmentsApi()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    const hero = await screen.findByRole('region', { name: 'Rendimento do mês' })
    const month = RETURN_SERIES.months.at(-1)!
    expect(within(hero).getByText(/% no mês/)).toBeInTheDocument()
    expect(within(hero).getAllByText(/R\$/).length).toBeGreaterThan(0)
    expect(month.gain).toBeDefined()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByText(/referência/i)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Cobertura das conexões' })).toBeNull()
    expect(screen.queryByRole('img', { name: /Alocação/i })).toBeNull()
  })

  it('lista as posições por classe e abre o detalhe com o resultado da instituição', async () => {
    stubInvestmentsApi()
    const user = userEvent.setup()
    renderPage()

    const fiis = await screen.findByRole('region', { name: 'Fundos imobiliários' })
    expect(await within(fiis).findByText('FII Alfa')).toBeInTheDocument()
    expect(within(fiis).getByText('FII Beta')).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Renda fixa' })).toBeInTheDocument()

    await user.click(within(fiis).getByRole('button', { name: /FII Alfa/ }))
    const drawer = await screen.findByRole('dialog', { name: 'FII Alfa' })
    expect(within(drawer).getByText('Resultado da instituição')).toBeInTheDocument()
  })

  it('mostra os proventos do ano numa linha que abre a lista', async () => {
    stubInvestmentsApi()
    const user = userEvent.setup()
    renderPage()

    const row = await screen.findByRole('button', { name: /Últimos 12 meses/ })
    await user.click(row)
    const dialog = await screen.findByRole('dialog', { name: 'Proventos' })
    const income = await within(dialog).findByRole('region', { name: 'Proventos' })
    expect(within(income).getAllByText(/R\$\s*12,50/).length).toBeGreaterThan(0)
  })

  it('mostra estado vazio quando o provedor não informa proventos', async () => {
    stubInvestmentsApi({
      income: {
        ...INCOME,
        total: '0.00',
        source: 'UNAVAILABLE',
        byMonth: [],
        byAsset: [],
        items: [],
      },
    })
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: /Últimos 12 meses/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Proventos' })
    expect(await within(dialog).findByText(/Nenhum provento/)).toBeInTheDocument()
  })
})
