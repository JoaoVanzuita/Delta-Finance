import { expect, test, type Page } from '@playwright/test'
import { installMockApi } from './mocks/mockApi'

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.familia',
  createdAt: '2026-10-22T12:00:00Z',
}

async function installEmptyStub(page: Page, pendingInternalMatches = 0): Promise<void> {
  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') return json(USER)
    if (path === '/accounts') return json({ items: [] })
    if (path === '/categories') return json({ items: [] })
    if (path === '/cards/overview') {
      return json({
        totalLimit: '0.00',
        nextDueDate: null,
        items: [],
      })
    }
    if (path === '/sync/status') {
      return json({
        integrations: [],
        connections: [],
        pendingJobs: 0,
        pendingInternalMatches,
      })
    }
    if (path === '/dashboard/summary') {
      return json({
        periodStart: '2026-10-01',
        periodEnd: '2026-10-31',
        periodResult: '0.00',
        currentBalance: '0.00',
        currentBalanceReferenceAt: null,
        income: '0.00',
        expenses: '0.00',
        pendingCount: 0,
        pendingIncome: '0.00',
        pendingExpenses: '0.00',
        pendingInternalMatches,
        lastSuccessfulSyncAt: null,
        cardOutstandingBalance: '0.00',
        investmentContributions: '0.00',
        investmentWithdrawals: '0.00',
        netInvestmentContributions: '0.00',
        investmentTrackingAvailable: false,
        balanceQuality: {
          coverageState: 'NOT_APPLICABLE',
          coverageReason: 'NO_CONNECTED_ACCOUNTS',
          connectionCount: 0,
          completeCount: 0,
          partialCount: 0,
          unknownCount: 0,
          errorCount: 0,
          actionRequiredCount: 0,
          temporaryErrorCount: 0,
          manualAccountCount: 0,
          freshnessState: 'UNKNOWN',
          freshnessReason: 'REFERENCE_MISSING',
        },
        nextInvoice: null,
      })
    }
    if (path === '/dashboard/timeseries') return json([])
    if (path === '/dashboard/categories') return json([])
    if (path === '/reports/entries') return json({ items: [], hasMore: false })
    return json({ items: [], hasMore: false })
  })
}

const ROUTINE = [
  ['Início', '/dashboard'],
  ['Extrato', '/transactions'],
  ['Planejar', '/budgets'],
  ['Patrimônio', '/wealth'],
] as const

test('desktop mostra quatro destinos, Novo e o avatar na lateral', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page, 2)
  await page.goto('/dashboard')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  await expect(nav.locator('a')).toHaveCount(4)
  for (const [label, href] of ROUTINE) {
    const link = nav.getByRole('link', { name: label })
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('href', new RegExp(`^${href}`))
  }
  await expect(nav.getByRole('link', { name: 'Configurações' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Extrato' })).toContainText('2')
  await expect(nav.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: 'Novo', exact: true })).toBeVisible()
  await expect(page.getByText(/saldos consolidados em BRL/)).toHaveCount(0)

  const avatar = page.getByRole('button', { name: /Menu da conta/ })
  await expect(avatar).toHaveCount(1)
  await avatar.click()
  await expect(page.getByRole('switch', { name: 'Ocultar valores' })).toBeVisible()
  await page.getByRole('link', { name: 'Configurações' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Configurações' })).toBeVisible()
})

test('sem pendências o contador de Extrato não renderiza badge', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page, 0)
  await page.goto('/dashboard')

  await expect(page.getByRole('link', { name: 'Extrato' })).toBeVisible()
  await expect(page.getByText('Ação necessária:')).toHaveCount(0)
})

test('tablet usa lateral e mantém o destino ativo em subrota', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 })
  await installEmptyStub(page)
  await page.goto('/reconciliation')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Extrato', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(nav.getByRole('link', { name: 'Patrimônio', exact: true })).toHaveAttribute(
    'title',
    'Patrimônio',
  )
  await expect(page).toHaveURL(/transactions\?toConfirm=true/)
})

test('mobile usa barra inferior com quatro destinos e + central', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installEmptyStub(page)
  await page.goto('/dashboard')

  await expect(page.getByRole('button', { name: 'Abrir navegação' })).toHaveCount(0)
  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  await expect(nav.locator('a')).toHaveCount(4)
  await expect(nav.getByRole('button', { name: 'Novo lançamento' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Menu da conta/ })).toHaveCount(1)
  await nav.getByRole('link', { name: 'Extrato', exact: true }).click()
  await expect(page).toHaveURL(/\/transactions/)
  await expect(nav.getByRole('link', { name: 'Extrato', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('a 320 px os rótulos cabem sem truncar nem estourar a barra', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await installEmptyStub(page)
  await page.goto('/dashboard')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  for (const [label] of ROUTINE) {
    const link = nav.getByRole('link', { name: label, exact: true })
    const text = link.locator('span').filter({ hasText: label }).last()
    const box = await text.boundingBox()
    const cell = await link.boundingBox()
    expect(box, label).not.toBeNull()
    expect(box!.x, label).toBeGreaterThanOrEqual(cell!.x - 0.5)
    expect(box!.x + box!.width, label).toBeLessThanOrEqual(cell!.x + cell!.width + 0.5)
    const clipped = await text.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
    expect(clipped, label).toBe(false)
  }
})

test('configurações: índice sem navegação repetida, e no celular a subpágina volta para Configurações', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installEmptyStub(page)
  await page.goto('/settings')
  await expect(page.getByRole('heading', { level: 1, name: 'Configurações' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Áreas das configurações' })).toHaveCount(0)

  await page.goto('/settings/privacy')
  await expect(page.getByRole('link', { name: 'Configurações', exact: true })).toHaveAttribute(
    'href',
    '/settings',
  )
  await expect(page.getByRole('navigation', { name: 'Áreas das configurações' })).toHaveCount(0)
})

test('fatura e cartão ficam sob Patrimônio, com as seções à mostra', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page)
  await page.goto('/invoices/inv-open')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav.getByRole('link', { name: 'Patrimônio', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('Patrimônio reúne as seções sem abas e Planejar reúne Orçamento, Contas fixas e Metas', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installMockApi(page)
  await page.goto('/wealth')

  await expect(page.getByRole('region', { name: 'Contas' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Investimentos' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Cartões' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Seções de patrimônio' })).toHaveCount(0)
  await page.getByRole('link', { name: /Rendimento do mês/ }).click()
  await expect(page).toHaveURL(/\/investments/)
  await expect(
    page.getByRole('main').getByRole('link', { name: 'Patrimônio', exact: true }),
  ).toBeVisible()

  await page.goto('/budgets')
  await expect(page.getByRole('heading', { level: 2, name: 'Contas fixas' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Metas' })).toBeVisible()
  await page.goto('/goals')
  await expect(page).toHaveURL(/\/budgets#metas/)
  await expect(
    page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', {
      name: 'Planejar',
      exact: true,
    }),
  ).toHaveAttribute('aria-current', 'page')
})

test('/cards e /accounts redirecionam para a seção de Patrimônio preservando a busca', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page)
  await page.goto('/cards?month=2026-11')
  await expect(page).toHaveURL(/\/wealth\?month=2026-11#cartoes$/)
  await page.goto('/accounts?month=2026-11')
  await expect(page).toHaveURL(/\/wealth\?month=2026-11#contas$/)
})
