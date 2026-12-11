import { expect, test, type Page, type Route } from '@playwright/test'

import { seedDb, type Db } from './mocks/db'
import { installMockApi } from './mocks/mockApi'

interface CapturedPost {
  readonly body: Record<string, unknown>
  readonly key: string | undefined
}

interface QuickEntryState {
  readonly db: Db
  readonly posts: CapturedPost[]
  failNextPost: boolean
}

function signedAmount(body: Record<string, unknown>): string {
  const amount = String(body.amount ?? '0')
  return body.type === 'CREDIT' ? amount : `-${amount}`
}

function transactionFromBody(
  body: Record<string, unknown>,
  id: string,
  accountId: string,
  amount: string,
  description: string,
): Record<string, unknown> {
  return {
    id,
    accountId,
    source: 'MANUAL',
    type: body.type,
    status: 'POSTED',
    postedOn: body.postedOn,
    amount,
    currency: 'BRL',
    description,
    editedFields: [],
    reconciliationState: 'NONE',
  }
}

async function installQuickEntryStub(page: Page): Promise<QuickEntryState> {
  const db = seedDb()
  const manualBank = {
    ...db.accounts[0]!,
    id: 'acc-manual-bank',
    alias: 'Conta Casa',
    type: 'BANK' as const,
    origin: 'MANUAL' as const,
    currentBalance: '500.00',
  }
  db.accounts.push(manualBank)
  await installMockApi(page, db)

  const state: QuickEntryState = { db, posts: [], failNextPost: false }

  await page.route('**/api/v1/transactions', async (route: Route) => {
    const request = route.request()
    if (request.method() !== 'POST') {
      return route.fallback()
    }
    if (state.failNextPost) {
      state.failNextPost = false
      return route.abort('failed')
    }

    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>
    state.posts.push({ body, key: request.headers()['idempotency-key'] })
    const accountId = String(body.accountId)
    const description = String(body.description)
    const amount = signedAmount(body)
    const id = `tx-quick-${state.posts.length}`
    const created = transactionFromBody(body, id, accountId, amount, description)
    state.db.transactions.unshift(created as never)
    if (body.type === 'TRANSFER') {
      state.db.transactions.unshift(
        transactionFromBody(
          body,
          `${id}-dest`,
          String(body.transferAccountId),
          String(body.amount),
          description,
        ) as never,
      )
    }
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(created),
    })
  })

  return state
}

test('abre o painel em uma ação a partir dos seis destinos', async ({ page }) => {
  await installQuickEntryStub(page)

  for (const path of ['/dashboard', '/transactions', '/accounts', '/budgets', '/investments']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Novo', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Novo lançamento' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Novo lançamento' })).toBeHidden()
  }

  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: /Menu da conta/ }).click()
  await page.getByRole('link', { name: 'Configurações' }).click()
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Novo lançamento' })).toBeVisible()
})

test.describe('toque', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 800 } })

  test('registra uma saída pelo teclado numérico enviando direction', async ({ page }) => {
    const state = await installQuickEntryStub(page)
    await page.goto('/transactions')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Novo lançamento' }).click()
    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' })

    for (const key of ['4', '2', '9', '0'])
      await dialog.getByRole('button', { name: key, exact: true }).click()
    const account = dialog.getByLabel('Conta', { exact: true })
    await account.selectOption({ index: 1 })
    await dialog.getByRole('button', { name: 'Registrar' }).click()

    await expect(dialog).toBeHidden()
    expect(state.posts).toHaveLength(1)
    expect(state.posts[0]?.body).toMatchObject({ direction: 'OUT', amount: '42.90' })
  })
})

test('no desktop registra uma saída digitando o valor, sem teclado virtual', async ({ page }) => {
  const state = await installQuickEntryStub(page)
  await page.goto('/transactions')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo lançamento' })

  await expect(dialog.getByRole('group', { name: 'Teclado numérico' })).toHaveCount(0)
  await dialog.getByLabel('Valor', { exact: true }).fill('4290')
  await expect(dialog.getByLabel('Valor', { exact: true })).toHaveValue('42,90')
  await dialog.getByLabel('Conta', { exact: true }).selectOption({ index: 1 })
  await dialog.getByRole('button', { name: 'Registrar' }).click()

  await expect(dialog).toBeHidden()
  expect(state.posts[0]?.body).toMatchObject({ direction: 'OUT', amount: '42.90' })
})
