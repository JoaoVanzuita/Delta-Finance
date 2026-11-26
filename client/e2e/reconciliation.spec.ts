import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.reconciliacao',
  createdAt: '2026-10-22T12:00:00Z',
}

const MATCH = {
  id: 'match-1',
  kind: 'TRANSFER',
  debitTransactionId: 'tx-debit',
  creditTransactionId: 'tx-credit',
  debit: {
    id: 'tx-debit',
    description: 'Transferência enviada',
    accountId: 'acc-a',
    accountName: 'Conta A',
    postedOn: '2026-10-15',
    amount: '-1500.00',
    currency: 'BRL',
    status: 'POSTED',
  },
  credit: {
    id: 'tx-credit',
    description: 'Transferência recebida',
    accountId: 'acc-b',
    accountName: 'Conta B',
    postedOn: '2026-10-16',
    amount: '1500.00',
    currency: 'BRL',
    status: 'POSTED',
  },
  differenceAmount: '0.00',
  differenceDays: 1,
  score: 96,
  status: 'PENDING',
  reason: 'Valor dentro da tolerância; contas distintas.',
  criteriaVersion: 'v2',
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
    if (path === '/internal-matches' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [MATCH], hasMore: false }),
      })
    }
    if (path === '/internal-matches/match-1/confirm' && method === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...MATCH, status: 'CONFIRMED' }),
      })
    }
    if (path === '/internal-matches/match-1/reject' && method === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...MATCH, status: 'REJECTED' }),
      })
    }
    if (path === '/transactions/tx-debit' || path === '/transactions/tx-credit') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MATCH.debit),
      })
    }
    if (path === '/accounts') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' })
  })
}

test('fila mostra frase financeira, diferença e disclosure antes de confirmar', async ({
  page,
}) => {
  await installStub(page)
  await page.goto('/reconciliation')
  await page.waitForLoadState('networkidle')

  await expect(page.getByText(/Saída de/)).toBeVisible()
  await expect(page.getByText(/entrada de/)).toBeVisible()
  await expect(page.getByText(/Conta A/).first()).toBeVisible()
  await expect(page.getByText(/Conta B/).first()).toBeVisible()
  await expect(page.getByText(/Diferença/)).toBeVisible()

  const disclosure = page.getByText('Por que sugerimos?').first()
  await disclosure.click()
  await expect(page.getByText(/96/).first()).toBeVisible()

  await page
    .getByRole('button', { name: /Confirmar/ })
    .first()
    .click()
  await expect(page.getByText(/confirmad/i).first()).toBeVisible({ timeout: 5_000 })
})

test('estado de reconciliação mantém acessibilidade', async ({ page }) => {
  await installStub(page)
  await page.goto('/reconciliation')
  await page.waitForLoadState('networkidle')
  const audit = await new AxeBuilder({ page: page as never })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
})
