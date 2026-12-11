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

/** Seção inline de Proventos: sem overlay; o resto da página tem outras seções com "Proventos". */
async function openIncomeSection(): Promise<HTMLElement> {
  await screen.findByRole('heading', { level: 1 })
  return screen.findByRole('region', { name: 'Proventos · 12 meses' })
}

function rowOf(text: RegExp): HTMLElement {
  const row = screen.getAllByRole('listitem').find((candidate) => {
    const content = candidate.textContent ?? ''
    return text.test(content) && !candidate.querySelector('li')
  })
  expect(row, String(text)).toBeDefined()
  return row!
}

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

    const section = await openIncomeSection()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: 'Registrar' }))
    const createDialog = await screen.findByRole('dialog', { name: 'Registrar provento' })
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

    await screen.findByText(/Dividendo · Manual/)
    await user.click(within(rowOf(/Dividendo · Manual/)).getByRole('button'))
    const editDialog = await screen.findByRole('dialog', { name: 'Editar provento' })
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

    await screen.findByText(/Dividendo · Manual/)
    await user.click(within(rowOf(/Dividendo · Manual/)).getByRole('button'))
    const deleteDialog = await screen.findByRole('dialog', { name: 'Editar provento' })
    await user.click(within(deleteDialog).getByRole('button', { name: 'Excluir' }))
    await user.click(within(deleteDialog).getByRole('button', { name: 'Confirmar exclusão' }))

    await waitFor(() => {
      expect(
        mock.mock.calls.some(
          ([url, init]) =>
            String(url).includes('/investments/income/') && init?.method === 'DELETE',
        ),
      ).toBe(true)
    })
    await waitFor(() => expect(screen.queryByText(/Dividendo · Manual/)).not.toBeInTheDocument())
  })

  it('salva custo informado e classificacao do usuario', async () => {
    const mock = stubInvestmentsApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1 })
    await user.click(await screen.findByRole('button', { name: /FII Alfa/ }))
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

  it('é uma seção da página: sem diálogo, sem tabela e sem rolagem lateral', async () => {
    stubInvestmentsApi({ income: FILLED_INCOME })
    renderPage()
    const section = await openIncomeSection()

    expect(screen.getByRole('heading', { name: /Proventos/ })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(section.id).toBe('proventos')
    expect(section).toHaveTextContent(/R\$\s*160,60/)
    const chart = within(section).getByRole('group', { name: 'Proventos por mês' })
    expect(chart).toHaveClass('grid-cols-12')
    expect(section.querySelector('.overflow-x-auto')).toBeNull()
    expect(section.querySelector('[class*="min-w-10"]')).toBeNull()
    expectPlainCopy(document.body)
  })

  it('é só informativo: legenda do último mês e barras sem controles', async () => {
    stubInvestmentsApi({ income: FILLED_INCOME })
    renderPage()
    const section = await openIncomeSection()

    const caption = section.querySelector('figcaption') as HTMLElement
    expect(caption).toHaveTextContent(/out\/2026.*110,60/)
    const chart = within(section).getByRole('group', { name: 'Proventos por mês' })
    expect(within(chart).queryByRole('button')).not.toBeInTheDocument()
    expect(within(chart).getByRole('img', { name: /^set\/2026/ })).toHaveAccessibleName(/50,00/)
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
    renderPage()
    const section = await openIncomeSection()

    const empty = within(section).getByText('Nenhum provento entre 27/10/2025 e 27/10/2026.')
    expect(empty).not.toHaveTextContent(/Registrar provento|conta|categoria|Dashboard|amplie/i)
    expect(section).not.toHaveTextContent(/R\$\s*0,00|Dashboard|amplie o período/)
    expect(within(section).getByRole('button', { name: 'Registrar' })).toBeInTheDocument()
    expectPlainCopy(section)
  })

  it('identifica a origem na linha e abre o lançamento só no item de conta', async () => {
    const error = vi.spyOn(console, 'error')
    stubInvestmentsApi({ income: FILLED_INCOME })
    renderPage()
    await openIncomeSection()

    const bank = rowOf(/15\/09\/2026/)
    expect(bank).toHaveTextContent('Conta de investimento')
    const link = within(bank).getByRole('link', {
      name: 'Abrir lançamento de AAAA11 de 15/09/2026',
    })
    expect(link).toHaveAttribute(
      'href',
      '/transactions?transactionId=tx-alfa&returnTo=%2Finvestments%3Ftab%3Dincome',
    )
    expect(within(bank).queryByRole('button')).not.toBeInTheDocument()

    for (const text of [/26\/10\/2026/, /10\/09\/2026/]) {
      const row = rowOf(text)
      expect(within(row).queryByRole('link')).not.toBeInTheDocument()
    }
    expect(rowOf(/26\/10\/2026/)).toHaveTextContent('Instituição')
    expect(within(rowOf(/26\/10\/2026/)).queryByRole('button')).not.toBeInTheDocument()
    expect(rowOf(/10\/09\/2026/)).toHaveTextContent('Manual')
    expect(within(rowOf(/10\/09\/2026/)).getByRole('button')).toBeInTheDocument()

    const unknown = rowOf(/05\/10\/2026/)
    expect(unknown).toHaveTextContent('Posição não identificada')
    expect(error.mock.calls.join(' ')).not.toMatch(/same key|unique "key"/)
    await expectNoA11yViolations()
  })

  it('abre "Editar provento" ao tocar num provento manual', async () => {
    stubInvestmentsApi({ income: FILLED_INCOME })
    const user = userEvent.setup()
    renderPage()
    await openIncomeSection()

    await user.click(within(rowOf(/10\/09\/2026/)).getByRole('button'))
    expect(await screen.findByRole('dialog', { name: 'Editar provento' })).toBeInTheDocument()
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
    renderPage()
    await openIncomeSection()

    const group = screen.getByRole('region', { name: 'Por ativo' })
    const groups = within(group).getAllByRole('listitem')
    expect(groups).toHaveLength(2)
    expect(groups[0]).toHaveTextContent('FII Alfa')
    expect(groups[0]).toHaveTextContent(/2 lançamentos · 12,3\s*% do período/)
    expect(groups[0]).toHaveTextContent(/1,00/)
    expect(groups[1]).toHaveTextContent('Posição não identificada')
    expect(groups[1]).toHaveTextContent(/ZZZZ11 · 1 lançamento · 87,7\s*% do período/)
    expect(groups[1]).toHaveTextContent(/999,00/)
  })

  it('marca a possível duplicidade só no manual apontado pelo servidor', async () => {
    stubInvestmentsApi({ income: FILLED_INCOME })
    renderPage()
    await openIncomeSection()

    expect(rowOf(/18\/10\/2026/)).toHaveTextContent('Possível duplicidade')
    expect(screen.getAllByText(/Possível duplicidade/)).toHaveLength(1)
  })

  it('avisa no formulário quando já há crédito na janela, sem bloquear', async () => {
    const mock = stubInvestmentsApi({ income: FILLED_INCOME })
    const user = userEvent.setup()
    renderPage()
    const section = await openIncomeSection()
    await user.click(within(section).getByRole('button', { name: 'Registrar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Registrar provento' })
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

    await user.type(within(dialog).getByLabelText('Valor (BRL)'), '5.00{Enter}')
    await waitFor(() =>
      expect(mock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true),
    )
  })
})
