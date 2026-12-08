import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InvestmentsPage } from '@/features/investments/pages/InvestmentsPage'
import { expectPlainCopy } from '@/test/copy'
import {
  FILLED_OVERVIEW,
  INCOME,
  OVERVIEW,
  RETURN_SERIES,
  stubInvestmentsApi,
} from '@/test/investmentsApiStub'
import { renderWithProviders } from '@/test/render'

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/investments" element={<InvestmentsPage />} />
    </Routes>,
    { route: '/investments' },
  )
}

async function region(name: string): Promise<HTMLElement> {
  return screen.findByRole('region', { name })
}

async function openTab(name: string) {
  const user = userEvent.setup()
  await screen.findByRole('tab', { name })
  await user.click(screen.getByRole('tab', { name }))
  return user
}

describe('dashboard de investimentos', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('mostra resumo, alocação e resultado no detalhe da posição', async () => {
    stubInvestmentsApi()
    renderPage()
    await openTab('Resumo')

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    const summary = await screen.findByRole('region', { name: 'Resumo' })
    expect(within(summary).getByText('R$ 1.750,00')).toBeInTheDocument()
    expect(within(summary).getByText('Instituição')).toBeInTheDocument()
    expect(summary).not.toHaveTextContent(/Não são receita do Dashboard|Inclui|Não informado/)
    expect(
      within(summary).getByText(
        /Resultado informado pela instituição e estimativa ficam no detalhe/i,
      ),
    ).toBeInTheDocument()

    const allocation = await region('Alocação')
    expect(within(allocation).getAllByText('Fundos imobiliários').length).toBeGreaterThan(0)
    expect(within(allocation).getAllByText('Renda fixa').length).toBeGreaterThan(0)
    expect(within(allocation).getAllByText(/85,7%/).length).toBeGreaterThan(0)
  })

  it('abre as posições da classe ao clicar na fatia da alocação', async () => {
    stubInvestmentsApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    expect(screen.queryByText('Planejar')).not.toBeInTheDocument()
    await openTab('Resumo')
    const allocation = await region('Alocação')
    expect(
      within(allocation).getByRole('img', { name: /Alocação por classe de investimento/i }),
    ).toBeInTheDocument()

    await user.click(within(allocation).getByRole('button', { name: /Fundos imobiliários:/ }))
    const classDialog = await screen.findByRole('dialog', { name: 'Fundos imobiliários' })
    expect(within(classDialog).getByText('FII Alfa')).toBeInTheDocument()
    expect(within(classDialog).getByText('FII Beta')).toBeInTheDocument()

    await user.click(within(classDialog).getByRole('button', { name: /FII Alfa/ }))
    expect(await screen.findByRole('dialog', { name: 'FII Alfa' })).toBeInTheDocument()
  })

  it('mostra evolução por classe e abre o snapshot do mês', async () => {
    stubInvestmentsApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    await openTab('Resumo')
    const history = await screen.findByRole('region', { name: 'Evolução dos investimentos' })
    expect(
      await within(history).findByRole('img', { name: /Evolução do valor investido/i }),
    ).toBeInTheDocument()
    expect(within(history).getAllByText(/R\$\s*1\.750,00/).length).toBeGreaterThan(0)

    await user.click(within(history).getAllByRole('button', { name: 'Detalhe' })[0]!)
    const detail = await screen.findByRole('dialog', { name: /Posição de 31\/10\/2026/ })
    expect(within(detail).getByText('FII Alfa (AAAA11)')).toBeInTheDocument()
    expect(within(detail).getByText('Renda fixa')).toBeInTheDocument()
  })

  it('filtra posições ativas e encerradas', async () => {
    stubInvestmentsApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    await screen.findByRole('tab', { name: 'Posições' })
    await user.click(screen.getByRole('tab', { name: 'Posições' }))
    const holdings = await region('Posições importadas')
    expect(await within(holdings).findByText('FII Alfa')).toBeInTheDocument()
    expect(within(holdings).getByText('CDB Alfa')).toBeInTheDocument()
    expect(within(holdings).queryByText('FII Gama')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Situação'), 'CLOSED')
    expect(
      await within(await region('Posições importadas')).findByText('FII Gama'),
    ).toBeInTheDocument()
    expect(
      within(await region('Posições importadas')).queryByText('FII Alfa'),
    ).not.toBeInTheDocument()
  })

  it('mostra proventos do provedor por mês e por ativo', async () => {
    stubInvestmentsApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    await screen.findByRole('tab', { name: 'Proventos' })
    await user.click(screen.getByRole('tab', { name: 'Proventos' }))
    const income = await region('Proventos')
    expect(within(income).getAllByText(/R\$\s*12,50/).length).toBeGreaterThan(0)
    expect(within(income).getAllByText('2026-10').length).toBeGreaterThan(0)
    expect(within(income).getByRole('img', { name: /Proventos mensais/i })).toBeInTheDocument()
    expect(within(income).getAllByText('FII Alfa').length).toBeGreaterThan(0)
  })

  it('não oferece a aba Aportes e mostra o aplicado no mês em Rendimento', async () => {
    stubInvestmentsApi({
      returns: {
        ...RETURN_SERIES,
        months: RETURN_SERIES.months.map((month) => ({ ...month, netApplied: '1500.00' })),
      },
    })
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    await screen.findByRole('tab', { name: 'Rendimento' })
    expect(screen.queryByRole('tab', { name: 'Aportes' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent?.trim())).toEqual([
      'Rendimento',
      'Resumo',
      'Posições',
      'Proventos',
    ])

    const summary = await region('Rendimento do mês')
    expect(within(summary).getByText('Aplicado no mês')).toBeInTheDocument()
    expect(within(summary).getAllByText(/R\$\s*1\.500,00/).length).toBeGreaterThan(0)

    // O link antigo com a aba removida abre Rendimento.
    window.history.pushState({}, '', '/investments?tab=contributions')
    await user.click(screen.getByRole('tab', { name: 'Resumo' }))
    await user.click(screen.getByRole('tab', { name: 'Rendimento' }))
    expect(await region('Rendimento do mês')).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Aportes' })).not.toBeInTheDocument()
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

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    await screen.findByRole('tab', { name: 'Proventos' })
    await user.click(screen.getByRole('tab', { name: 'Proventos' }))
    const income = await region('Proventos')
    expect(
      within(income).getByText('Nenhum provento entre 27/10/2025 e 27/10/2026.'),
    ).toBeInTheDocument()
    expect(income).not.toHaveTextContent('Nenhum provento no período')
  })

  it.each([
    ['MIXED', 'Mais de uma origem'],
    ['BANK', 'Conta de investimento'],
    ['PROVIDER', 'Instituição'],
    ['MANUAL', 'Manual'],
  ] as const)('resume a origem %s sem avisos', async (incomeSource, label) => {
    stubInvestmentsApi({ overview: { ...FILLED_OVERVIEW, incomeSource } })
    renderPage()
    await openTab('Resumo')

    const summary = await region('Resumo')
    const card = within(summary).getByText('Proventos recebidos (12 meses)').parentElement!
    expect(card).toHaveTextContent(/R\$\s*160,60/)
    expect(within(card).getByText(label)).toBeInTheDocument()
    expect(summary).not.toHaveTextContent(
      /Não são receita do Dashboard|Inclui|Não informado|origem não informada|proventos informados pela instituição/,
    )
    expectPlainCopy(summary)
  })

  it('mostra travessão sem rótulo quando não há proventos', async () => {
    stubInvestmentsApi({
      overview: { ...OVERVIEW, incomeLast12Months: '0.00', incomeSource: 'UNAVAILABLE' },
    })
    renderPage()
    await openTab('Resumo')

    const summary = await region('Resumo')
    const card = within(summary).getByText('Proventos recebidos (12 meses)').parentElement!
    expect(within(card).getByText('—')).toBeInTheDocument()
    expect(card.querySelectorAll('dd')).toHaveLength(1)
  })

  it('não exibe dados compartilhados nem cadastro de posição manual', async () => {
    stubInvestmentsApi()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    expect(
      await screen.findByRole('heading', { name: 'Dados compartilhados da importação' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Compartilha investimentos').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Não compartilha investimentos').length).toBeGreaterThan(0)
    expect(screen.queryByText(/nenhuma posição foi inventada/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/A instituição declarou recursos/i)).not.toBeInTheDocument()
    const notShared = screen
      .getAllByText('Não compartilha investimentos')[0]!
      .closest('li') as HTMLElement
    expect(within(notShared).queryByText('Recursos')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Posições manuais' })).not.toBeInTheDocument()
  })
})
