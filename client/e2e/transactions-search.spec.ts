import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.busca',
  createdAt: '2026-10-22T12:00:00Z',
}

const FIRST_PAGE = {
  id: 'tx-1',
  accountId: 'acc-1',
  categoryId: 'cat-1',
  categoryName: 'Feira',
  source: 'MANUAL',
  type: 'DEBIT',
  status: 'POSTED',
  postedOn: '2026-10-20',
  amount: '-45.00',
  currency: 'BRL',
  description: 'Conta de luz',
  editedFields: [],
  reconciliationState: 'NONE',
}

const OLD = {
  ...FIRST_PAGE,
  id: 'tx-old',
  description: 'Padaria Histórica',
  postedOn: '2025-01-05',
}

const ACCENTED = {
  ...FIRST_PAGE,
  id: 'tx-accent',
  description: 'Alimentação Central',
}

async function installStub(page: Page) {
  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(USER),
      })
    }
    if (path === '/accounts') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'acc-1',
              type: 'BANK',
              origin: 'MANUAL',
              alias: 'Conta Casa',
              currency: 'BRL',
              currentBalance: '500.00',
              status: 'ACTIVE',
            },
          ],
        }),
      })
    }
    if (path === '/categories') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [{ id: 'cat-1', name: 'Feira', kind: 'EXPENSE', predefined: false, active: true }],
        }),
      })
    }
    if (path === '/transactions') {
      const q = url.searchParams.get('q')
      const fullCoverage = { status: 'FULL', indexedCount: 40, totalCount: 40 }
      let body: unknown
      if (q === 'antiga' || q === 'padaria') {
        body = { items: [OLD], hasMore: false, total: 1, coverage: fullCoverage }
      } else if (q === 'alimentacao' || q === 'alim') {
        body = { items: [ACCENTED], hasMore: false, total: 1, coverage: fullCoverage }
      } else if (q === 'parcial') {
        body = {
          items: [FIRST_PAGE],
          hasMore: false,
          total: 1,
          coverage: { status: 'PARTIAL', indexedCount: 12, totalCount: 40 },
        }
      } else if (q === 'nada') {
        body = { items: [], hasMore: false, total: 0, coverage: fullCoverage }
      } else {
        body = { items: [FIRST_PAGE], hasMore: false, total: null, coverage: null }
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      })
    }
    return route.fulfill({ status: 404, body: '{}' })
  })
}

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

test('busca global encontra transação fora da primeira página', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions?range=all')
  await page.waitForLoadState('networkidle')

  await expect(page.getByText('Conta de luz')).toBeVisible()
  await page.getByRole('searchbox').fill('antiga')
  await expect(page.getByText('Padaria Histórica')).toBeVisible({ timeout: 5_000 })
  await expect(page.getByText(/busca em todo o histórico/)).toBeVisible()
  await expect(page.getByText('Conta de luz')).toHaveCount(0)
  await expect(page).toHaveURL(/q=antiga/)
})

test('acentos, prefixo e estados de cobertura são explícitos', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions?range=all')
  await page.waitForLoadState('networkidle')

  const input = page.getByRole('searchbox')
  await input.fill('alimentacao')
  await expect(page.getByText('Alimentação Central')).toBeVisible({ timeout: 5_000 })

  await input.fill('parcial')
  await expect(page.getByText(/busca parcial \(12 de 40\)/)).toBeVisible({ timeout: 5_000 })

  await input.fill('nada')
  await expect(page.getByRole('heading', { name: 'Nenhum resultado para esta busca' })).toBeVisible(
    {
      timeout: 5_000,
    },
  )
})

test('estado de busca mantém acessibilidade e teclado', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions?range=all')
  await page.waitForLoadState('networkidle')
  await page.getByRole('searchbox').fill('antiga')
  await expect(page.getByText('Padaria Histórica')).toBeVisible({ timeout: 5_000 })

  await page.getByRole('searchbox').focus()
  await page.keyboard.press('Tab')
  const audit = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
  expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
})
