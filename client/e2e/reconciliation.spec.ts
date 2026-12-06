import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.transferencia',
  createdAt: '2026-10-22T12:00:00Z',
}

const TRANSACTION = {
  id: 'tx-out',
  accountId: 'acc-a',
  categoryId: 'cat-1',
  categoryName: 'Transferências',
  source: 'IMPORTED',
  type: 'DEBIT',
  status: 'POSTED',
  postedOn: '2026-11-30',
  amount: '-200.00',
  currency: 'BRL',
  description: 'Transferência enviada',
  editedFields: [],
  reconciliationState: 'MATCHED',
  matching: {
    kind: 'TRANSFER',
    origin: 'AUTO',
    matchId: 'match-1',
    actions: ['UNDO'],
    reviewOptions: [],
  },
}

const PAGE = {
  items: [TRANSACTION],
  nextCursor: null,
  hasMore: false,
  total: 1,
  coverage: null,
  toConfirmCount: 1,
}

async function installStub(page: Page) {
  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')
    const method = route.request().method()
    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(USER),
      })
    }
    if (path === '/sync/status') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ pendingInternalMatches: 1, connections: [] }),
      })
    }
    if (path === '/accounts' || path === '/categories') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' })
    }
    if (path === '/transactions/summary' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          scope: 'PERIOD',
          from: '2026-11-01',
          to: '2026-11-30',
          income: '0.00',
          expenses: '0.00',
          result: '0.00',
          countedCount: 1,
          excluded: [],
          otherCurrencies: [],
          carriedInstallments: null,
          months: [],
          coverage: null,
        }),
      })
    }
    if (path === '/transactions' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(PAGE),
      })
    }
    if (path === '/transactions/tx-out') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(TRANSACTION),
      })
    }
    if (path === '/transactions/tx-out/transfer-candidates') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [] }),
      })
    }
    if (path === '/transactions/tx-out/category-history') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"items":[],"hasMore":false}',
      })
    }
    if (path === '/internal-matches/match-1/undo' && method === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...TRANSACTION, matching: null, status: 'REJECTED' }),
      })
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"items":[],"hasMore":false}',
    })
  })
}

test('favorito antigo chega à lista A confirmar com o chip do recorte', async ({ page }) => {
  await installStub(page)
  await page.goto('/reconciliation')
  await page.waitForLoadState('networkidle')

  await expect(page).toHaveURL(/\/transactions\?toConfirm=true/)
  await expect(page.getByRole('heading', { level: 1, name: 'Transações' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'A confirmar (1)' })).toBeVisible()
  await expect(page.getByText('Transferência enviada')).toBeVisible()
  await expect(page.getByText(/Entre suas contas/)).toBeVisible()
  // Nenhum conceito técnico da tela antiga é exposto.
  await expect(page.getByText(/score|pontuação/i)).toHaveCount(0)
})

test('detalhe mostra o vínculo e desfaz pelo Não é', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions?toConfirm=true')
  await page.waitForLoadState('networkidle')

  await page
    .getByRole('button', { name: /Transferência enviada/ })
    .first()
    .click()
  const drawer = page.getByRole('dialog')
  await expect(drawer.getByRole('heading', { name: 'Detalhes da transação' })).toBeVisible()
  await expect(drawer.getByText('Entre suas contas')).toBeVisible()
  await expect(drawer.getByText('Reconhecida automaticamente')).toBeVisible()

  const undo = page.waitForRequest(
    (request) =>
      request.method() === 'POST' &&
      request.url().includes('/api/v1/internal-matches/match-1/undo'),
  )
  await drawer.getByRole('button', { name: 'Não é' }).click()
  await undo
})

test('a lista A confirmar mantém acessibilidade', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions?toConfirm=true')
  await page.waitForLoadState('networkidle')
  const audit = await new AxeBuilder({ page: page as never })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
})
