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
  excludedFromAnalysis: false,
  tags: [
    {
      id: 'tag-1',
      name: 'café',
      color: '#FF8800',
      createdAt: '2026-10-01T12:00:00Z',
      archivedAt: null,
    },
  ],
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
    { reason: 'IGNORED_BY_USER', count: 2, amount: null },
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
    if (path === '/tags') {
      return json({
        tags: [
          {
            id: 'tag-1',
            name: 'café',
            color: '#FF8800',
            createdAt: '2026-10-01T12:00:00Z',
            archivedAt: null,
          },
        ],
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
  await page.goto('/transactions?month=2026-11')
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

  await expect(page).toHaveURL(/month=2026-10/)
  await expect(page).not.toHaveURL(/(?:from|to)=/)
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

test('aplica mês, intervalo e histórico às requisições de lista e resumo', async ({ page }) => {
  await installStub(page)
  const rows = [
    { ...PURCHASE, id: 'before', postedOn: '2026-10-31', description: 'Café anterior' },
    { ...PURCHASE, id: 'start', postedOn: '2026-11-01', description: 'Café no primeiro dia' },
    { ...PURCHASE, id: 'end', postedOn: '2026-11-30', description: 'Café no último dia' },
    { ...PURCHASE, id: 'after', postedOn: '2026-12-01', description: 'Café posterior' },
  ].map((row) => ({ ...row, invoiceId: null, invoiceDueDate: null }))
  const observed: URL[] = []
  await page.route(/\/api\/v1\/transactions(?:\/summary)?\?/, (route) => {
    const url = new URL(route.request().url())
    observed.push(url)
    const from = url.searchParams.get('from')
    const to = url.searchParams.get('to')
    const items = rows.filter(
      (row) => (!from || row.postedOn >= from) && (!to || row.postedOn <= to),
    )
    const coverage = { status: 'PARTIAL', indexedCount: 4, totalCount: 5 }
    return route.fulfill({
      json: url.pathname.endsWith('/summary')
        ? { ...SUMMARY, scope: from || to ? 'PERIOD' : 'LAST_12_MONTHS', coverage }
        : { items, total: items.length, hasMore: false, coverage },
    })
  })
  async function expectDates(from: string | null, to: string | null) {
    await expect
      .poll(
        () =>
          new Set(
            observed
              .filter(
                (url) =>
                  url.searchParams.get('from') === from &&
                  url.searchParams.get('to') === to &&
                  url.searchParams.get('q') === 'café' &&
                  !url.searchParams.has('month') &&
                  !url.searchParams.has('range'),
              )
              .map((url) => url.pathname),
          ).size,
      )
      .toBe(2)
  }
  await page.goto('/transactions?month=2026-11&q=caf%C3%A9')
  await expectDates('2026-11-01', '2026-11-30')
  await expect(page.getByText('Café no primeiro dia')).toBeVisible()
  await expect(page.getByText('Café no último dia')).toBeVisible()
  await expect(page.getByText('Café anterior')).toHaveCount(0)
  await expect(page.getByText('Café posterior')).toHaveCount(0)
  await expect(page.getByText(/Total parcial/)).toBeVisible()
  const drawer = page.getByRole('dialog', { name: 'Filtros de transações' })
  await page.getByRole('button', { name: /Mais filtros/ }).click()
  await drawer.getByLabel('Período').selectOption('interval')
  await drawer.getByLabel('De', { exact: true }).fill('2026-11-20')
  await drawer.getByLabel('Até', { exact: true }).fill('2026-12-05')
  await drawer.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expectDates('2026-11-20', '2026-12-05')
  await expect(page.getByText('Café no primeiro dia')).toHaveCount(0)
  await expect(page.getByText('Café posterior')).toBeVisible()
  await page.getByRole('button', { name: /Mais filtros/ }).click()
  await drawer.getByLabel('Período').selectOption('all')
  await drawer.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expectDates(null, null)
  await expect(page.getByText('Café anterior')).toBeVisible()
  await expect(page.getByText('Últimos 12 meses', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Remover.*Todo o histórico/ }).click()
  await expect(page.getByRole('button', { name: /Escolher mês, novembro de 2026/ })).toBeVisible()
})

test('linha ignorada aparece na barra e o filtro vai para a URL e para a consulta', async ({
  page,
}) => {
  await installStub(page)
  const ignored = {
    ...PURCHASE,
    id: 'tx-ignored',
    description: 'Compra de terceiro',
    excludedFromAnalysis: true,
  }
  await page.route('**/api/v1/transactions**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/transactions')) {
      return route.fulfill({ json: { items: [ignored], hasMore: false, total: 1 } })
    }
    return route.fulfill({ json: SUMMARY })
  })
  const observed: URL[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/v1/transactions')) observed.push(url)
  })

  await page.goto('/transactions?month=2026-11')
  await expect(page.getByText('Ignorada').first()).toBeVisible()
  const totals = page.getByRole('region', { name: 'Totais do filtro' })
  await expect(totals).toContainText('2 ignoradas nas análises')

  await page.getByRole('button', { name: 'Mais filtros' }).click()
  await page.getByLabel('Ignoradas nas análises').check()
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()

  await expect(page).toHaveURL(/excludedFromAnalysis=true/)
  await expect
    .poll(() =>
      observed.some(
        (url) =>
          url.pathname === '/api/v1/transactions' &&
          url.searchParams.get('excludedFromAnalysis') === 'true',
      ),
    )
    .toBe(true)
})

test('filtra por tag e mantém a série do recorte', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions?tagId=tag-1&month=2026-10')

  await expect(page.getByText('Tag: café')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Totais do filtro' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Saídas por mês' })).toBeVisible()
})
