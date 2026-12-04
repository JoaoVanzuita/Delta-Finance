import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InvestmentsPage } from '@/features/investments/pages/InvestmentsPage'
import { FILLED_INCOME, stubInvestmentsApi } from '@/test/investmentsApiStub'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/investments" element={<InvestmentsPage />} />
    </Routes>,
    { route: '/investments' },
  )
}

describe('investimentos sem aconselhamento', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    stubInvestmentsApi()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('explica a importação automática sem prometer cotação', async () => {
    renderPage()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Investimentos' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/posições importadas do Meu Pluggy/i)).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Cobertura das conexões' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Posições manuais' })).not.toBeInTheDocument()
    expect(screen.queryByText(/cotação em tempo real/i)).not.toBeInTheDocument()
  })

  it('não oferece recomendação, ranking ou chamada de compra, venda ou alocação', async () => {
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    const forbidden = /comprar|vender|investir agora|melhor investimento/i
    expect(screen.queryByRole('button', { name: forbidden })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: forbidden })).not.toBeInTheDocument()
    expect(screen.queryByText(forbidden)).not.toBeInTheDocument()
  })

  it('oferece em Proventos só abrir, editar e excluir', async () => {
    vi.unstubAllGlobals()
    stubInvestmentsApi({ income: FILLED_INCOME })
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    await user.click(await screen.findByRole('tab', { name: 'Proventos' }))
    const panel = await screen.findByRole('tabpanel')
    const table = await within(panel).findByRole('table', {
      name: 'Proventos de investimento por lançamento',
    })

    for (const row of within(table).getAllByRole('row').slice(1)) {
      const actions = [
        ...within(row).queryAllByRole('button'),
        ...within(row).queryAllByRole('link'),
      ].map((control) => control.textContent)
      const source = row.textContent?.includes('Conta de investimento')
        ? ['Abrir lançamento']
        : within(row).queryByText('Manual')
          ? ['Editar', 'Excluir']
          : []
      expect(actions).toEqual(source)
    }
    const forbidden = /comprar|vender|recomend|sugest|aloca|resgat/i
    expect(panel).not.toHaveTextContent(forbidden)
    await expectNoA11yViolations()

    await user.click(within(panel).getByRole('button', { name: 'Registrar provento' }))
    const dialog = await screen.findByRole('dialog', { name: 'Registrar provento manual' })
    expect(dialog).not.toHaveTextContent(forbidden)
    expect(within(dialog).queryByRole('button', { name: forbidden })).not.toBeInTheDocument()
  })

  it('mantém acessibilidade WCAG 2.1 A/AA', async () => {
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    await expectNoA11yViolations()
  })
})
