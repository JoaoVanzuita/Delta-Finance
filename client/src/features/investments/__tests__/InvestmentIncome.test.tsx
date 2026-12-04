import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InvestmentsPage } from '@/features/investments/pages/InvestmentsPage'
import { expectNoA11yViolations } from '@/test/axe'
import { expectPlainCopy } from '@/test/copy'
import { FILLED_INCOME, INCOME, stubInvestmentsApi } from '@/test/investmentsApiStub'
import { renderWithProviders } from '@/test/render'

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/investments" element={<InvestmentsPage />} />
    </Routes>,
    { route: '/investments' },
  )
}

async function openIncomeTab(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
  await user.click(await screen.findByRole('tab', { name: 'Proventos' }))
  const region = await screen.findByRole('region', { name: 'Proventos' })
  await within(region).findByRole('button', { name: 'Registrar provento' })
  return region
}

function ledgerTable(region: HTMLElement): HTMLElement {
  return within(region).getByRole('table', { name: 'Proventos de investimento por lançamento' })
}

function rowOf(region: HTMLElement, text: RegExp): HTMLElement {
  const row = within(ledgerTable(region))
    .getAllByRole('row')
    .find((candidate) => text.test(candidate.textContent ?? ''))
  expect(row, String(text)).toBeDefined()
  return row!
}

const DASHBOARD_TOOLTIP = 'Também entra nas receitas do Dashboard.'

describe('proventos manuais e custo informado', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('registra, edita e exclui provento manual', async () => {
    const mock = stubInvestmentsApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    await screen.findByRole('tab', { name: 'Proventos' })
    await user.click(screen.getByRole('tab', { name: 'Proventos' }))
    await user.click(await screen.findByRole('button', { name: 'Registrar provento' }))
    const createDialog = await screen.findByRole('dialog', { name: 'Registrar provento manual' })
    await user.selectOptions(within(createDialog).getByLabelText('Posição'), 'holding-1')
    await user.type(within(createDialog).getByLabelText('Valor (BRL)'), '7.50')
    await user.type(within(createDialog).getByLabelText('Descrição (opcional)'), 'Dividendo manual')
    await user.click(within(createDialog).getByRole('button', { name: 'Registrar provento' }))

    await waitFor(() => {
      const post = mock.mock.calls.find(
        ([url, init]) => String(url).endsWith('/investments/income') && init?.method === 'POST',
      )
      expect(post).toBeDefined()
      expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
        providerInvestmentId: 'holding-1',
        incomeType: 'DIVIDEND',
        amount: '7.50',
        description: 'Dividendo manual',
      })
    })

    const income = await screen.findByRole('region', { name: 'Proventos' })
    expect(await within(income).findByRole('cell', { name: 'Dividendo' })).toBeInTheDocument()
    expect(within(income).getByText('Manual')).toBeInTheDocument()

    const manualRow = within(income).getByRole('cell', { name: 'Dividendo' }).closest('tr')
    expect(manualRow).not.toBeNull()
    await user.click(within(manualRow as HTMLElement).getByRole('button', { name: 'Editar' }))
    const editDialog = await screen.findByRole('dialog', { name: 'Editar provento manual' })
    const amount = within(editDialog).getByLabelText('Valor (BRL)')
    await user.clear(amount)
    await user.type(amount, '8.00')
    await user.click(within(editDialog).getByRole('button', { name: 'Salvar provento' }))

    await waitFor(() => {
      const patch = mock.mock.calls.find(
        ([url, init]) => String(url).includes('/investments/income/') && init?.method === 'PATCH',
      )
      expect(patch).toBeDefined()
      expect(JSON.parse(String(patch?.[1]?.body))).toMatchObject({ amount: '8.00' })
    })

    const editedRow = within(await screen.findByRole('region', { name: 'Proventos' }))
      .getByRole('cell', { name: 'Dividendo' })
      .closest('tr')
    expect(editedRow).not.toBeNull()
    await user.click(within(editedRow as HTMLElement).getByRole('button', { name: 'Excluir' }))
    await user.click(within(editedRow as HTMLElement).getByRole('button', { name: 'Confirmar' }))

    await waitFor(() => {
      expect(
        mock.mock.calls.some(
          ([url, init]) =>
            String(url).includes('/investments/income/') && init?.method === 'DELETE',
        ),
      ).toBe(true)
    })
    await waitFor(() => {
      expect(
        within(screen.getByRole('region', { name: 'Proventos' })).queryByRole('cell', {
          name: 'Dividendo',
        }),
      ).not.toBeInTheDocument()
    })
  })

  it('salva custo informado e classificacao do usuario', async () => {
    const mock = stubInvestmentsApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Investimentos' })
    await screen.findByRole('tab', { name: 'Posições' })
    await user.click(screen.getByRole('tab', { name: 'Posições' }))
    const card = (await screen.findByRole('heading', { level: 3, name: 'FII Alfa' })).closest(
      'li',
    ) as HTMLElement
    await user.click(within(card).getByRole('button', { name: 'Ver detalhes' }))
    const drawer = await screen.findByRole('dialog', { name: 'FII Alfa' })
    await user.type(within(drawer).getByLabelText('Custo informado (BRL)'), '900.00')
    await user.click(within(drawer).getByRole('button', { name: 'Salvar custo' }))

    await waitFor(() => {
      const patch = mock.mock.calls.find(
        ([url, init]) =>
          String(url).endsWith('/holdings/holding-1/cost-basis') && init?.method === 'PATCH',
      )
      expect(patch).toBeDefined()
      expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ costBasis: '900.00' })
    })
    expect(await within(drawer).findByText('Custo informado atualizado.')).toBeInTheDocument()

    await user.selectOptions(within(drawer).getByLabelText('Classificação'), 'ACAO')
    await user.click(within(drawer).getByRole('button', { name: 'Salvar classificação' }))
    await waitFor(() => {
      const patch = mock.mock.calls.find(
        ([url, init]) =>
          String(url).endsWith('/holdings/holding-1/asset-class') && init?.method === 'PATCH',
      )
      expect(patch).toBeDefined()
      expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ assetClass: 'ACAO' })
    })
  })
})

describe('proventos por origem', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('mostra no cabeçalho só o período', async () => {
    stubInvestmentsApi({ income: FILLED_INCOME })
    const user = userEvent.setup()
    renderPage()
    const region = await openIncomeTab(user)

    expect(within(region).getByText('27/10/2025 a 27/10/2026')).toBeInTheDocument()
    expect(region).not.toHaveTextContent(
      /Proventos não entram|origem não informada|instituição e manual/,
    )
    expectPlainCopy(region)
  })

  it('descreve só o período quando não há proventos', async () => {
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
    const region = await openIncomeTab(user)

    const empty = within(region).getByText('Nenhum provento entre 27/10/2025 e 27/10/2026.')
    expect(empty).not.toHaveTextContent(/Registrar provento|conta|categoria|Dashboard|amplie/i)
    expect(region.textContent?.match(/27\/10\/2025/g)).toHaveLength(1)
    expect(region).not.toHaveTextContent(/R\$\s*0,00|Dashboard|amplie o período/)
    expect(within(region).getByRole('button', { name: 'Registrar provento' })).toBeInTheDocument()
    expectPlainCopy(region)
  })

  it('identifica a origem e dá acesso ao lançamento só no item de conta', async () => {
    const error = vi.spyOn(console, 'error')
    stubInvestmentsApi({ income: FILLED_INCOME })
    const user = userEvent.setup()
    renderPage()
    const region = await openIncomeTab(user)

    const bank = rowOf(region, /15\/09\/2026/)
    expect(within(bank).getByText('Conta de investimento')).toBeInTheDocument()
    expect(within(bank).getByText('Conta de investimento')).toHaveAccessibleDescription(
      DASHBOARD_TOOLTIP,
    )
    const link = within(bank).getByRole('link', {
      name: 'Abrir lançamento de AAAA11 de 15/09/2026',
    })
    expect(link).toHaveTextContent('Abrir lançamento')
    expect(link).toHaveAttribute(
      'href',
      '/transactions?transactionId=tx-alfa&returnTo=%2Finvestments%3Ftab%3Dincome',
    )
    expect(within(bank).queryByRole('button', { name: /Editar|Excluir/ })).not.toBeInTheDocument()

    for (const text of [/26\/10\/2026/, /10\/09\/2026/]) {
      const row = rowOf(region, text)
      expect(row).not.toHaveTextContent(DASHBOARD_TOOLTIP)
      expect(within(row).queryByRole('link')).not.toBeInTheDocument()
    }
    expect(within(rowOf(region, /26\/10\/2026/)).getByText('Instituição')).toBeInTheDocument()
    expect(within(rowOf(region, /10\/09\/2026/)).getByText('Manual')).toBeInTheDocument()

    const unknown = rowOf(region, /ZZZZ11/)
    expect(within(unknown).getByText('Posição não identificada')).toBeInTheDocument()
    expect(
      within(unknown).getByRole('link', { name: 'Abrir lançamento de ZZZZ11 de 05/10/2026' }),
    ).toBeInTheDocument()
    expect(
      within(region).getAllByRole('link', {
        name: 'Abrir lançamento de posição não identificada de 05/10/2026',
      }).length,
    ).toBeGreaterThan(0)

    const list = within(region).getByRole('list', { name: 'Proventos por lançamento' })
    expect(within(list).getAllByText('Conta de investimento')).toHaveLength(4)
    expect(list).not.toHaveTextContent('Sem ações')
    expect(error.mock.calls.join(' ')).not.toMatch(/same key|unique "key"/)
    expectPlainCopy(region)
  })

  it('leva o foco do teclado à origem e ao link', async () => {
    stubInvestmentsApi({ income: FILLED_INCOME })
    const user = userEvent.setup()
    renderPage()
    const region = await openIncomeTab(user)
    const bank = rowOf(region, /15\/09\/2026/)
    const source = within(bank).getByText('Conta de investimento')

    source.focus()
    expect(source).toHaveFocus()
    await user.tab()
    expect(within(bank).getByRole('link')).toHaveFocus()
    await expectNoA11yViolations()
  })

  it('exibe o agrupamento por ativo como a API entrega', async () => {
    stubInvestmentsApi({
      income: {
        ...FILLED_INCOME,
        byAsset: [
          {
            investmentId: 'holding-1',
            investmentName: 'FII Alfa',
            code: 'AAAA11',
            amount: '1.00',
            count: 2,
            sharePercent: '12.3',
          },
          {
            investmentId: null,
            investmentName: null,
            code: 'ZZZZ11',
            amount: '999.00',
            count: 1,
            sharePercent: '87.7',
          },
        ],
      },
    })
    const user = userEvent.setup()
    renderPage()
    const region = await openIncomeTab(user)

    const groups = within(within(region).getByRole('region', { name: 'Por ativo' })).getAllByRole(
      'listitem',
    )
    expect(groups).toHaveLength(2)
    expect(groups[0]).toHaveTextContent('FII Alfa')
    expect(groups[0]).toHaveTextContent(/2 lançamentos · 12,3\s*% do período/)
    expect(groups[0]).toHaveTextContent(/R\$\s*1,00/)
    expect(groups[1]).toHaveTextContent('Posição não identificada')
    expect(groups[1]).toHaveTextContent(/ZZZZ11 · 1 lançamento · 87,7\s*% do período/)
    expect(groups[1]).toHaveTextContent(/R\$\s*999,00/)
  })

  it('marca a possível duplicidade só no manual apontado pelo servidor', async () => {
    stubInvestmentsApi({ income: FILLED_INCOME })
    const user = userEvent.setup()
    renderPage()
    const region = await openIncomeTab(user)
    const tooltip = /Há crédito de R\$\s*43,10 em 16\/10 na conta de investimento\./

    const badge = within(rowOf(region, /18\/10\/2026/)).getByRole('note', {
      name: /^Possível duplicidade\. Há crédito de R\$\s*43,10 em 16\/10/,
    })
    expect(badge).toHaveTextContent('Possível duplicidade')
    expect(badge).toHaveAccessibleDescription(tooltip)
    expect(within(ledgerTable(region)).getAllByText('Possível duplicidade')).toHaveLength(1)
    expect(region).not.toHaveTextContent('Se for o mesmo provento')
  })

  it('avisa no formulário quando já há crédito na janela, sem bloquear', async () => {
    const mock = stubInvestmentsApi({ income: FILLED_INCOME })
    const user = userEvent.setup()
    renderPage()
    const region = await openIncomeTab(user)
    await user.click(within(region).getByRole('button', { name: 'Registrar provento' }))
    const dialog = await screen.findByRole('dialog', { name: 'Registrar provento manual' })
    expect(dialog).not.toHaveTextContent(/Proventos do período\.|Use quando a instituição/)

    const date = within(dialog).getByLabelText('Data')
    await user.clear(date)
    await user.type(date, '2026-10-18')
    await within(dialog).findByRole('option', { name: /FII Beta/ })
    await user.selectOptions(within(dialog).getByLabelText('Posição'), 'holding-2')

    const warning = await within(dialog).findByText(
      /Já há crédito de R\$\s*43,10 em 16\/10 na conta de investimento para esta posição\. Se for o mesmo provento, não é preciso registrá-lo\./,
    )
    expect(warning.closest('[role="status"]')).not.toBeNull()
    expect(warning).not.toHaveTextContent(/BBBB11|corrija o lançamento/)
    expect(within(dialog).getByRole('link', { name: 'Abrir lançamento' })).toHaveAttribute(
      'href',
      '/transactions?transactionId=tx-beta&returnTo=%2Finvestments%3Ftab%3Dincome',
    )
    await expectNoA11yViolations()
    expectPlainCopy(dialog)

    await user.selectOptions(within(dialog).getByLabelText('Posição'), 'holding-1')
    await waitFor(() => expect(dialog).not.toHaveTextContent('Já há crédito'))

    await user.selectOptions(within(dialog).getByLabelText('Posição'), 'holding-2')
    await within(dialog).findByText(/Já há crédito/)
    await user.clear(date)
    await user.type(date, '2026-10-25')
    await waitFor(() => expect(dialog).not.toHaveTextContent('Já há crédito'))
    await waitFor(() =>
      expect(
        mock.mock.calls.some(([url]) => String(url).includes('from=2026-10-20&to=2026-10-30')),
      ).toBe(true),
    )
    expect(dialog).not.toHaveTextContent('Já há crédito')

    // A consulta da janela não sobrescreve a lista da aba.
    expect(within(ledgerTable(region)).getAllByRole('row')).toHaveLength(8)

    await user.type(within(dialog).getByLabelText('Valor (BRL)'), '5.00{Enter}')
    await waitFor(() =>
      expect(mock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true),
    )
  })
})
