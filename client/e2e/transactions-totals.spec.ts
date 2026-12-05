import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Totais e série mensal do filtro de Transações. Dados sintéticos. */

const USER = {
  id: '22222222-2222-2222-2222-222222222222',
  username: 'alice.totais',
  createdAt: '2026-11-22T12:00:00Z',
}

const PURCHASE = {
  id: 'tx-1',
  accountId: 'acc-1',
  categoryId: 'cat-1',
  categoryName: 'Café',
  source: 'MANUAL',
  type: 'DEBIT',
  status: 'POSTED',
  postedOn: '2026-10-20',
  amount: '-15.00',
  currency: 'BRL',
  description: 'Café Centro',
  editedFields: [],
  reconciliationState: 'NONE',
  invoiceId: 'inv-1',
  invoiceDueDate: '2026-11-05',
}

const SUMMARY = {
  scope: 'LAST_12_MONTHS',
  from: '2025-12-01',
  to: '2026-11-22',
  income: '1000.00',
  expenses: '12345.67',
  result: '-11345.67',
  countedCount: 4,
  excluded: [
    { reason: 'OWN_TRANSFER', count: 1, amount: '200.00' },
    { reason: 'INVOICE_PAYMENT', count: 1, amount: '122.00' },
    { reason: 'FOREIGN_CURRENCY', count: 1, amount: null },
  ],
  otherCurrencies: [{ currency: 'USD', count: 1, income: '0.00', expenses: '20.00' }],
  carriedInstallments: { count: 1, amount: '100.00' },
  months: [
    '2025-12',
    ...Array.from({ length: 11 }, (_, index) => `2026-${String(index + 1).padStart(2, '0')}`),
  ].map((month, index) => ({ month, expenses: `${(index + 1) * 10}.00` })),
  coverage: { status: 'FULL', indexedCount: 5, totalCount: 5 },
}

async function installStub(page: Page) {
  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') return json(USER)
    if (path === '/accounts') {
      return json({
        items: [
          {
            id: 'acc-1',
            type: 'CREDIT',
            origin: 'MANUAL',
            alias: 'Cartão Alfa',
            currency: 'BRL',
            currentBalance: '0.00',
            status: 'ACTIVE',
          },
        ],
      })
    }
    if (path === '/categories') {
      return json({
        items: [{ id: 'cat-1', name: 'Café', kind: 'EXPENSE', predefined: false, active: true }],
      })
    }
    if (path === '/transactions/summary') return json(SUMMARY)
    if (path === '/transactions') {
      return json({ items: [PURCHASE], hasMore: false, total: 1, coverage: SUMMARY.coverage })
    }
    return route.fulfill({ status: 404, body: '{}' })
  })
}

async function search(page: Page) {
  await page.goto('/transactions')
  await page.getByRole('searchbox').fill('café')
  await expect(page.getByRole('region', { name: 'Totais do filtro' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Saídas por mês' })).toBeVisible()
}

for (const width of [320, 375, 768, 1280]) {
  test(`totais e série cabem em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await installStub(page)
    await search(page)

    const totals = page.getByRole('region', { name: 'Totais do filtro' })
    await expect(totals).toContainText('Saídas')
    await expect(totals).toContainText('Inclui parcelas de compras anteriores')
    await expect(page.getByText(/Fatura vence 05\/11/)).toBeVisible()
    await expect(
      page.getByRole('list', { name: 'Saídas por mês' }).getByRole('listitem'),
    ).toHaveCount(12)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
}

test('tocar num mês aplica o período na URL', async ({ page }) => {
  await installStub(page)
  await search(page)

  await page.getByRole('button', { name: /^out de 2026/ }).click()

  await expect(page).toHaveURL(/from=2026-10-01/)
  await expect(page).toHaveURL(/to=2026-10-31/)
  await expect(page).toHaveURL(/q=caf/)
})

test('máscara esconde os valores da barra e da série', async ({ page }) => {
  await page.addInitScript((userId) => {
    for (const namespace of [userId, `user:${userId}`, 'guest']) {
      window.localStorage.setItem(`delta.dashboard.visibility.${namespace}`, 'true')
    }
  }, USER.id)
  await installStub(page)
  await search(page)

  const totals = page.getByRole('region', { name: 'Totais do filtro' })
  await expect(totals).toContainText('R$ ••••')
  const markup = await totals.evaluate((element) => element.outerHTML)
  expect(markup).not.toMatch(/12\.345|11\.345|1\.000|200,00|122,00/)
  const series = await page
    .getByRole('list', { name: 'Saídas por mês' })
    .evaluate((element) => element.outerHTML)
  expect(series).not.toMatch(/\d+,\d{2}/)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`totais sem violações de acessibilidade no tema ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await installStub(page)
    await search(page)

    const audit = await new AxeBuilder({ page: page as never })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
  })
}
