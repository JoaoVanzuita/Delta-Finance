import { expect, test } from '@playwright/test'

import { installMockApi } from './mocks/mockApi'
import { seedDb } from './mocks/db'

/**
 * Regressão de apresentação financeira.
 *
 * Os valores vêm do banco fictício e dos endpoints mockados; o teste garante que
 * a UI continua exibindo os totais consolidados sem recalculá-los nem misturar
 * moedas. Nenhuma regra de negócio é exercitada aqui — a autoridade continua no
 * backend e nas suítes de serviço.
 */
test('dashboard preserva resultado, receitas, despesas, saldo e dívida de cartões', async ({
  page,
}) => {
  await installMockApi(page)
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')

  // O saldo e a dívida consolidada saíram do Início (F29); resultado, entrou e saiu ficam.
  for (const value of ['R$ 12.627,90', 'R$ 16.200,00', 'R$ 3.572,10']) {
    await expect(page.getByText(value).first()).toBeVisible()
  }
  await expect(page.getByRole('heading', { level: 2, name: 'Cartões' })).toBeVisible()
})

test('patrimônio separa ativos, passivos, cartão e moeda não consolidada', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/wealth')
  await page.waitForLoadState('networkidle')

  for (const value of ['R$ 266.682,10', 'R$ 253.612,10', 'R$ 13.070,00']) {
    await expect(page.getByText(value).first()).toBeVisible()
  }
  await expect(page.getByText('Cartão Alfa').first()).toBeVisible()
  await expect(page.getByText('Conta Dólar').first()).toBeVisible()
  await expect(page.getByText('Moeda não suportada na consolidação (USD).').first()).toBeVisible()
  await expect(page.getByText(/Alguns itens não compõem os totais/)).toBeVisible()
})

test('investimentos preservam valor atual, proventos e resultados distintos', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/investments')
  await page.waitForLoadState('networkidle')
  // A aba inicial é "Rendimento" (F17); os valores atuais ficam em "Resumo".
  await page.getByRole('tab', { name: 'Resumo' }).click()

  await expect(page.getByText('R$ 1.500,00').first()).toBeVisible()
  await expect(page.getByText('R$ 12,50').first()).toBeVisible()
  await expect(page.getByText(/Resultado informado pela instituição e estimativa/)).toBeVisible()
  await expect(page.getByText(/O resultado estimado não é rendimento realizado/)).toBeVisible()

  // Resultado informado e estimado ficam por posição, na aba "Posições".
  await page.getByRole('tab', { name: 'Posições' }).click()
  await expect(page.getByText('R$ 50,00').first()).toBeVisible()
  await expect(page.getByText('Resultado estimado', { exact: true }).first()).toBeVisible()

  await page.getByRole('tab', { name: 'Proventos' }).click()
  const income = page.getByRole('region', { name: 'Proventos', exact: true })
  await expect(income.getByRole('heading', { name: 'Por ativo' })).toBeVisible()
})

test('cartões e faturas mantêm status, saldo devedor e origem', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/cards')
  await page.waitForLoadState('networkidle')

  await expect(page.getByText('Limite total', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('R$ 1.070,00').first()).toBeVisible()
  await expect(page.getByText('Cartão Alfa').first()).toBeVisible()

  await page.goto('/invoices/inv-open')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  await expect(page.getByText('R$ 220,00').first()).toBeVisible()
  await expect(page.getByText('Fatura do banco')).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Instituição' })).toBeVisible()
})

test('conta manual percorre lista, detalhe, movimentos e reserva por teclado', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/accounts')
  await page.waitForLoadState('networkidle')

  const accountLink = page
    .getByRole('article')
    .filter({ hasText: 'Conta Corrente' })
    .getByRole('link', { name: 'Ver detalhes' })
  await accountLink.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Conta Corrente' })).toBeVisible()

  const movementsTab = page.getByRole('tab', { name: 'Movimentações' })
  await movementsTab.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('tabpanel', { name: 'Movimentações' })).toBeVisible()

  const overviewTab = page.getByRole('tab', { name: 'Visão geral' })
  await overviewTab.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Saldos reservados' })).toBeVisible()
  await expect(page.getByText('Data de referência')).toBeVisible()
})

test('contas excluídas identificam instituição, referência e falha isolada', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/accounts')
  await page.waitForLoadState('networkidle')

  await expect(page.getByText('R$ 6.682,10')).toBeVisible()
  await expect(page.getByText(/2 de 2 contas ativas em BRL/)).toBeVisible()
  await expect(page.getByText('Banco Alfa').first()).toBeVisible()

  await page.getByText('Outras contas').click()
  await expect(page.getByRole('heading', { name: 'Banco Dólar' })).toBeVisible()
  await expect(page.getByText('Conta Dólar')).toBeVisible()
  const dollar = page.getByRole('article').filter({ hasText: 'Conta Dólar' })
  await expect(dollar.getByText(/Data do saldo indisponível|Saldo em/)).toBeVisible()

  // Falha isolada do caixa preserva o saldo e a referência já lidos.
  await page.route('**/api/v1/accounts/acc-bank/cash-summary**', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ code: 'INTERNAL_ERROR', detail: 'Falha simulada.' }),
    }),
  )
  await page.goto('/accounts/acc-bank')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('R$ 5.432,10').first()).toBeVisible()
  await expect(page.getByText('Caixa do período indisponível')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tentar novamente' }).first()).toBeVisible()
})

test('cartão e fatura abrem o mesmo diálogo de pagamento', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/cards/acc-card?month=2026-11&invoiceId=inv-open')
  await page.waitForLoadState('networkidle')

  const card = page.getByRole('main')
  await card.getByRole('button', { name: 'Registrar pagamento' }).first().click()
  let dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText(/Cartão Alfa · ciclo/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dialog).toBeHidden()

  await page.goto('/invoices/inv-open')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Registrar pagamento' }).click()
  dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText(/Cartão Alfa · ciclo/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dialog).toBeHidden()
})

test('pagamento integral pelo resumo do cartão atualiza o diálogo e os dois resumos', async ({
  page,
}) => {
  const db = seedDb()
  await installMockApi(page, db)
  await page.goto('/cards/acc-card?month=2026-11&invoiceId=inv-open')
  await page.waitForLoadState('networkidle')

  await page.getByRole('main').getByRole('button', { name: 'Registrar pagamento' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
  await dialog.getByLabel('Valor (R$)').fill('220,00')
  // Clique duplo não pode confirmar duas vezes nem criar duas baixas.
  await dialog.getByRole('button', { name: 'Registrar pagamento' }).dblclick()

  await expect(dialog).toBeHidden()
  await expect(page.getByRole('status').filter({ hasText: 'Pagamento registrado' })).toContainText(
    'Restante: R$ 0,00',
  )
  const invoice = db.invoices.find((item) => item.id === 'inv-open')
  expect(invoice?.payments?.length).toBe(1)
  expect(invoice?.paymentsTotal).toBe('220.00')
  expect(invoice?.outstanding).toBe('0.00')

  await page.goto('/invoices/inv-open')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('Pago', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Restante', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('R$ 220,00').first()).toBeVisible()
  await expect(page.getByText('R$ 0,00').first()).toBeVisible()

  await page.goto('/cards/acc-card?month=2026-11&invoiceId=inv-open')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('Pago', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Restante', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('R$ 220,00').first()).toBeVisible()
  await expect(page.getByText('R$ 0,00').first()).toBeVisible()
})

test('metas preservam alvo, progresso e fonte', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/goals')
  await page.waitForLoadState('networkidle')

  // Planejar v2: a meta aparece na seção Metas com o progresso; alvo e valor atual ficam no detalhe.
  const goals = page.getByRole('region', { name: 'Metas' })
  await expect(goals.getByRole('img', { name: 'Reserva de emergência: 50%' })).toBeVisible()
  await goals.getByRole('button', { name: /Reserva de emergência, abrir detalhes/ }).click()
  const detail = page.getByRole('dialog')
  await expect(detail.getByText('R$ 20.000,00').first()).toBeVisible()
  await expect(detail.getByText('R$ 10.000,00').first()).toBeVisible()
})

test('total por categoria, Dashboard, Orçamento e composição consultam a mesma competência', async ({
  page,
}) => {
  const db = seedDb()
  await installMockApi(page, db)
  const category = 'cat-alimentacao'
  const revision = 'rev-budget-2026-10'
  const projection = [
    { date: '2026-09-30', amount: '22.00' },
    { date: '2026-10-01', amount: '880.50' },
    { date: '2026-11-01', amount: '33.00' },
  ]
  const totalFor = (from: string | null, to: string | null) =>
    projection.find(({ date }) => from && to && date >= from && date <= to)?.amount ?? '0.00'
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const from = url.searchParams.get('from')
    const to = url.searchParams.get('to')
    const total = totalFor(from, to)
    if (
      url.pathname === '/api/v1/transactions/summary' ||
      url.pathname === '/api/v1/dashboard/categories'
    ) {
      expect([from, to]).toEqual(['2026-10-01', '2026-10-31'])
    }
    const answer = (json: unknown) =>
      route.fulfill({ json, headers: { 'Spending-Revision': revision } })
    if (url.pathname === '/api/v1/transactions/summary') {
      expect(url.searchParams.get('categoryId')).toBe(category)
      return answer({
        scope: 'PERIOD',
        income: '0.00',
        expenses: total,
        result: `-${total}`,
        countedCount: 1,
        excluded: [],
        otherCurrencies: [],
        months: [],
      })
    }
    if (url.pathname === '/api/v1/dashboard/categories') {
      return answer([
        { categoryId: category, categoryName: 'Alimentação', amount: total, transactionCount: 1 },
      ])
    }
    if (url.pathname === '/api/v1/budgets/months/2026-10/entries') {
      expect(url.searchParams.get('categoryId')).toBe(category)
      expect(url.searchParams.get('expectedRevision')).toBe(revision)
      return answer({
        items: [
          {
            lineId: 'linha-outubro',
            sourceType: 'TRANSACTION',
            sourceId: 'compra-outubro',
            transactionId: 'compra-outubro',
            occurredOn: '2026-10-01',
            description: 'Compra classificada em Alimentação',
            origin: 'MANUAL',
            originalAmount: '-880.50',
            originalCurrency: 'BRL',
            contribution: '880.50',
          },
        ],
        hasMore: false,
      })
    }
    return route.fallback()
  })

  await page.goto(`/transactions?month=2026-10&categoryId=${category}`)
  await expect(page.getByRole('region', { name: 'Totais do mês' })).toContainText(/R\$\s*880,50/)
  await page.getByRole('link', { name: 'Início' }).click()
  // O Início mostra o mesmo total da categoria que a lista de Transações.
  await expect(page.getByRole('link', { name: /Alimentação/ }).first()).toContainText(/880,50/)

  await page.getByRole('link', { name: 'Planejar' }).click()
  await expect(page.getByText(/R\$\s*880,50/).first()).toBeVisible()
  // O total do Orçamento leva à mesma lista (sem diálogo de composição): mesma competência e categoria.
  await expect(
    page.getByRole('link', { name: /^Ver lançamentos de Alimentação/ }).first(),
  ).toHaveAttribute('href', /\/transactions\?month=2026-10&categoryId=cat-alimentacao$/)
})

test('navegação entre os quatro destinos preserva valores, seleção e faturas', async ({ page }) => {
  const db = seedDb()
  await installMockApi(page, db)
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')

  for (const value of ['R$ 12.627,90', 'R$ 16.200,00', 'R$ 3.572,10']) {
    await expect(page.getByText(value).first()).toBeVisible()
  }

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await nav.getByRole('link', { name: /^Extrato/ }).click()
  await expect(page).toHaveURL(/\/transactions/)
  await expect(page.getByRole('region', { name: 'Totais do mês' })).toBeVisible()
  await nav.getByRole('link', { name: /^Início/ }).click()
  await expect(page.getByText('R$ 12.627,90').first()).toBeVisible()

  await nav.getByRole('link', { name: /^Patrimônio/ }).click()
  await page.getByRole('link', { name: 'Contas e cartões', exact: true }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Cartões', exact: true })).toBeVisible()
  await expect(page.getByText('Cartão Alfa').first()).toBeVisible()
  await expect(page.getByText('R$ 1.070,00').first()).toBeVisible()
  await page.goto('/invoices/inv-open')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('Fatura do banco')).toBeVisible()

  await nav.getByRole('link', { name: /^Planejar/ }).click()
  await expect(page.getByRole('region', { name: 'Orçamento do mês' })).toBeVisible()
  await page.getByRole('link', { name: 'Gerenciar', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Contas fixas' })).toBeVisible()
  await nav.getByRole('link', { name: /^Patrimônio/ }).click()
  await page.getByRole('link', { name: 'Investimentos', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Patrimônio', exact: true }).first()).toBeVisible()
})
