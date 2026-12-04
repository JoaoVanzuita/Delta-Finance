import { expect, test } from '@playwright/test'

import { installMockApi } from '../screenshots/mockApi'
import { seedDb } from '../screenshots/db'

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

  for (const value of [
    'R$ 12.627,90',
    'R$ 16.200,00',
    'R$ 3.572,10',
    'R$ 6.682,10',
    'R$ 1.070,00',
  ]) {
    await expect(page.getByText(value).first()).toBeVisible()
  }
  await expect(page.getByRole('link', { name: 'Acompanhar cartões' })).toBeVisible()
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

  await expect(page.getByText('R$ 1.500,00').first()).toBeVisible()
  await expect(page.getByText('R$ 12,50').first()).toBeVisible()
  await expect(page.getByText('R$ 50,00').first()).toBeVisible()
  await expect(page.getByText('Resultado informado pela instituição')).toBeVisible()
  await expect(page.getByText('Resultado estimado', { exact: true })).toBeVisible()
  await expect(page.getByText(/O resultado estimado não é rendimento realizado/)).toBeVisible()
  await expect(page.getByText('Instituição', { exact: true }).first()).toBeVisible()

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
  await page.goto('/cards/acc-card')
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
  await page.goto('/cards/acc-card')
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

  await page.goto('/cards/acc-card')
  await page.waitForLoadState('networkidle')
  const strip = page.getByRole('link', { name: /Fatura atual/ }).first()
  await expect(strip).toContainText('R$ 220,00')
  await expect(strip).toContainText('R$ 0,00')
})

test('metas preservam alvo, progresso e alocações planejadas', async ({ page }) => {
  await installMockApi(page)
  await page.goto('/goals')
  await page.waitForLoadState('networkidle')

  await expect(page.getByRole('heading', { name: 'Reserva de emergência' })).toBeVisible()
  await expect(page.getByText('R$ 20.000,00').first()).toBeVisible()
  await expect(page.getByText('R$ 10.000,00').first()).toBeVisible()
  await expect(page.getByText('50%').first()).toBeVisible()
})
