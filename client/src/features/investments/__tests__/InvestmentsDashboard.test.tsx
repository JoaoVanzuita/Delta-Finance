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

    await screen.findByRole('heading', { level: 1 })
    const hero = await screen.findByRole('region', { name: 'Rendimento do mês' })
    const month = RETURN_SERIES.months.at(-1)!
    expect(within(hero).getByText(/% no mês/)).toBeInTheDocument()
    expect(within(hero).getAllByText(/R\$/).length).toBeGreaterThan(0)
    expect(month.gain).toBeDefined()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByText(/referência/i)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Cobertura das conexões' })).toBeNull()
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

  it('mostra a alocação em barra logo abaixo do herói, uma parte por classe', async () => {
    stubInvestmentsApi()
    renderPage()

    const bar = await screen.findByRole('img', { name: /^Alocação:/ })
    expect(bar.querySelectorAll('[data-segment]').length).toBeGreaterThan(0)
    expect(bar.querySelector('[data-segment]')).toHaveStyle({
      background: 'var(--df-category-1)',
    })
  })

  it('mostra os proventos do ano na página, sem abrir diálogo', async () => {
    stubInvestmentsApi()
    renderPage()

    const income = await screen.findByRole('region', { name: 'Proventos · 12 meses' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(income).getAllByText(/12,50/).length).toBeGreaterThan(0)
  })

  it('rola até #proventos pela linha de proventos recebidos', async () => {
    stubInvestmentsApi()
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('region', { name: 'Proventos · 12 meses' })
    await user.click(await screen.findByRole('button', { name: /Últimos 12 meses/ }))
    expect(scroll).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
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
    renderPage()

    expect(await screen.findByText(/Nenhum provento/)).toBeInTheDocument()
  })
})
