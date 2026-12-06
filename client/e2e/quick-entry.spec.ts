import { expect, test, type Page, type Route } from '@playwright/test'

import { seedDb, type Db } from '../screenshots/db'
import { installMockApi } from '../screenshots/mockApi'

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

test('registra um café em 375 px sem sair do Início e conserva o mês e os filtros', async ({
  page,
}) => {
  const state = await installQuickEntryStub(page)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/transactions?month=2026-10')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Novo lançamento' }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Conta', { exact: true }).selectOption('acc-cash')
  await dialog.getByLabel('Valor (R$)').fill('12,50')
  await dialog.getByLabel('Descrição').fill('Café')
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click()

  await expect(page.getByText('Lançamento registrado.')).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/transactions\?month=2026-10$/)
  expect(state.posts).toHaveLength(1)
  expect(state.posts[0]?.body).toMatchObject({
    accountId: 'acc-cash',
    type: 'DEBIT',
    amount: '12.50',
    description: 'Café',
  })
  expect(state.posts[0]?.key).toBeTruthy()

  const stored = await page.evaluate(
    (userId) => window.localStorage.getItem(`delta.quick-entry.last-account.${userId}`),
    state.db.user.id,
  )
  expect(stored).toBe('acc-cash')
})

test('registra receita e transferência com duas pernas de efeito consolidado zero', async ({
  page,
}) => {
  const state = await installQuickEntryStub(page)
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  let dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await dialog.getByRole('button', { name: 'Receita' }).click()
  await dialog.getByLabel('Conta', { exact: true }).selectOption('acc-cash')
  await dialog.getByLabel('Valor (R$)').fill('30,00')
  await dialog.getByLabel('Descrição').fill('Venda')
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(page.getByText('Lançamento registrado.')).toBeVisible()

  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await dialog.getByRole('button', { name: 'Transferência' }).click()
  await dialog.getByLabel('Conta', { exact: true }).selectOption('acc-cash')
  await dialog.getByLabel('Conta de destino').selectOption('acc-manual-bank')
  await dialog.getByLabel('Valor (R$)').fill('100,00')
  await dialog.getByLabel('Descrição').fill('Para poupança')
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => state.posts.length).toBe(2)

  expect(state.posts.map((post) => post.body.type)).toEqual(['CREDIT', 'TRANSFER'])
  expect(state.posts[1]?.body).toMatchObject({
    amount: '100.00',
    transferAccountId: 'acc-manual-bank',
  })
  const legs = state.db.transactions.filter((transaction) =>
    ['tx-quick-2', 'tx-quick-2-dest'].includes(String(transaction.id)),
  )
  expect(legs).toHaveLength(2)
  expect(legs.map((leg) => leg.amount).sort()).toEqual(['-100.00', '100.00'])
})

test('repete explicitamente o mesmo corpo e a mesma chave após resposta perdida', async ({
  page,
}) => {
  const state = await installQuickEntryStub(page)
  state.failNextPost = true
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await dialog.getByLabel('Conta', { exact: true }).selectOption('acc-cash')
  await dialog.getByLabel('Valor (R$)').fill('12,50')
  await dialog.getByLabel('Descrição').fill('Café')
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click()

  await expect(dialog.getByText(/A resposta não chegou/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Repetir envio' }).click()
  await expect(page.getByText('Lançamento registrado.')).toBeVisible()
  await expect(dialog).toBeHidden()

  expect(state.posts).toHaveLength(1)
  expect(state.posts[0]?.key).toBeTruthy()
  expect(
    state.db.transactions.filter((transaction) => transaction.id === 'tx-quick-1'),
  ).toHaveLength(1)
})

test('reutiliza a última conta, isola titulares, descarta rascunho e grava uma vez no modo completo', async ({
  page,
}) => {
  const state = await installQuickEntryStub(page)
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  let dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await dialog.getByLabel('Conta', { exact: true }).selectOption('acc-cash')
  await dialog.getByLabel('Valor (R$)').fill('12,50')
  await dialog.getByLabel('Descrição').fill('Café')
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(page.getByText('Lançamento registrado.')).toBeVisible()

  await page.reload()
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await expect(dialog.getByLabel('Conta', { exact: true })).toHaveValue('acc-cash')

  await dialog.getByLabel('Valor (R$)').fill('99,00')
  await dialog.getByLabel('Descrição').fill('Rascunho descartado')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await expect(dialog.getByLabel('Valor (R$)')).toHaveValue('')
  await expect(dialog.getByLabel('Descrição')).toHaveValue('')

  await dialog.getByLabel('Valor (R$)').fill('15,00')
  await dialog.getByLabel('Descrição').fill('Ajuste completo')
  await dialog.getByRole('button', { name: 'Mais opções' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(page.getByLabel('Valor (R$)')).toHaveValue('15,00')
  await page.getByRole('button', { name: 'Registrar lançamento' }).click()
  await expect(page.getByText('Lançamento registrado.')).toBeVisible()

  expect(state.posts).toHaveLength(2)
  expect(state.posts[1]?.body).toMatchObject({ amount: '15.00', description: 'Ajuste completo' })
  expect(page.url()).not.toContain('Ajuste')
  expect(page.url()).not.toContain('15,00')
  const storedValues = await page.evaluate(() => Object.values(window.localStorage).join('|'))
  expect(storedValues).not.toContain('Ajuste completo')

  state.db.user = {
    ...state.db.user,
    id: '22222222-2222-2222-2222-222222222222',
    username: 'bob.familia',
  }
  await page.reload()
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await expect(dialog.getByLabel('Conta', { exact: true })).toHaveValue('')
})
