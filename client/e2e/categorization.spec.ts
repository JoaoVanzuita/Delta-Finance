import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.categorizacao',
  createdAt: '2026-10-22T12:00:00Z',
}

const CATEGORIES = [
  { id: 'cat-1', name: 'Feira', kind: 'EXPENSE', active: true },
  { id: 'cat-2', name: 'Casa', kind: 'EXPENSE', active: true },
]

function transaction(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tx-1',
    accountId: 'acc-1',
    categoryId: null,
    categoryName: null,
    categorySource: 'PROVIDER',
    source: 'IMPORTED',
    type: 'DEBIT',
    status: 'POSTED',
    postedOn: '2026-10-20',
    amount: '-45.00',
    currency: 'BRL',
    description: 'Padaria Central',
    editedFields: [],
    reconciliationState: 'NONE',
    excludedFromAnalysis: false,
    providerCategory: 'Food and drink',
    externalIdMasked: '1234',
    ...overrides,
  }
}

const RULE = {
  id: 'rule-1',
  name: 'Padaria',
  matcherKind: 'TOKEN',
  matcherValue: 'padaria',
  categoryId: 'cat-2',
  categoryName: 'Casa',
  priority: 500,
  definitionVersion: 1,
  active: true,
}

const BATCH = {
  id: 'batch-1',
  mode: 'SELECTION',
  status: 'PREVIEW',
  categoryId: 'cat-2',
  categoryName: 'Casa',
  candidateCount: 2,
  affectedCount: 2,
  protectedCount: 0,
  overrideCount: 0,
  appliedCount: 0,
  failedCount: 0,
  previewExpiresAt: '2026-11-24T23:59:59Z',
  sample: [
    {
      transactionId: 'tx-1',
      description: 'Padaria Central',
      accountName: 'Conta Casa',
      amount: '-45.00',
      currency: 'BRL',
      postedOn: '2026-10-20',
      result: 'PENDING',
    },
  ],
}

async function installStub(page: Page) {
  let lastBatch: Record<string, unknown> = BATCH
  let current = transaction()
  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    const method = request.method()
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') return json(USER)
    if (path === '/accounts') {
      return json({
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
      })
    }
    if (path === '/categories') return json({ items: CATEGORIES })
    if (path === '/tags' && method === 'GET') {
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
    if (path === '/tags' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, unknown>
      return json(
        {
          id: 'tag-new',
          name: body.name,
          color: body.color ?? '#64748B',
          createdAt: '2026-10-01T12:00:00Z',
          archivedAt: null,
        },
        201,
      )
    }
    if (path.startsWith('/tags/') && method === 'PATCH') {
      return json({
        id: path.split('/').pop(),
        name: 'café',
        color: '#64748B',
        createdAt: '2026-10-01T12:00:00Z',
        archivedAt: '2026-10-02T12:00:00Z',
      })
    }
    if (path.startsWith('/tags/') && method === 'DELETE') {
      return route.fulfill({ status: 204, body: '' })
    }
    if (path === '/transactions/summary') {
      return json({ countedCount: 0, excluded: [], otherCurrencies: [], months: [] })
    }
    if (path === '/transactions' && method === 'GET') {
      return json({ items: [current], hasMore: false, total: 2, coverage: null })
    }
    if (path.startsWith('/transactions/') && path.endsWith('/category-history')) {
      return json({ items: [], hasMore: false })
    }
    if (path === '/transactions/tx-1' && method === 'GET') return json(current)
    if (path === '/transactions/tx-1' && method === 'PATCH') {
      const body = request.postDataJSON() as Record<string, unknown>
      current = transaction({
        categoryId: body.clearCategory ? null : (body.categoryId ?? 'cat-2'),
        categorySource: 'USER_OVERRIDE',
      })
      return json(current)
    }
    if (path === '/transactions/category-batches/preview') {
      const body = request.postDataJSON() as Record<string, unknown>
      if (body.mode === 'SET_EXCLUDED') {
        lastBatch = {
          ...BATCH,
          mode: 'SET_EXCLUDED',
          categoryId: null,
          categoryName: null,
          targetExcludedFromAnalysis: body.targetExcludedFromAnalysis,
          affectedFields: ['excludedFromAnalysis'],
          sample: BATCH.sample.map((item) => ({
            ...item,
            previousExcludedFromAnalysis: false,
          })),
        }
        return json(lastBatch)
      }
      if (body.mode === 'ALL_FILTER') {
        // Mesmo com dois lançamentos no filtro, o conjunto do lote é grande o bastante para
        // exigir revisão antes de aplicar.
        lastBatch = { ...BATCH, mode: 'ALL_FILTER', candidateCount: 60, affectedCount: 60 }
        return json(lastBatch)
      }
      lastBatch = BATCH
      return json(BATCH)
    }
    if (path === '/transactions/category-batches/batch-1/apply') {
      return json({ ...lastBatch, status: 'APPLIED', appliedCount: lastBatch.affectedCount })
    }
    if (path === '/transactions/category-batches/batch-1/undo') {
      return json({ ...lastBatch, status: 'REVERTED', appliedCount: lastBatch.affectedCount })
    }
    if (path === '/categorization-rules' && method === 'GET') return json([RULE])
    if (path === '/categorization-rules' && method === 'POST') {
      return json({ ...RULE, id: 'rule-new', name: 'Nova regra' }, 201)
    }
    if (path === '/categorization-rules/rule-1' && method === 'PATCH') {
      return json({ ...RULE, active: false })
    }
    if (path === '/categorization-rules/rule-1/preview') {
      return json({
        ...BATCH,
        mode: 'RULE',
        ruleId: 'rule-1',
        currencies: [{ key: 'BRL', count: 2, total: '90.00' }],
        statuses: [{ key: 'POSTED', count: 2 }],
        types: [{ key: 'DEBIT', count: 2 }],
        conflicts: [
          {
            ruleId: 'rule-1',
            ruleName: 'Padaria',
            priority: 500,
            matchedCount: 2,
            winnerCount: 2,
            winner: true,
          },
        ],
      })
    }
    if (path === '/categorization-rules/rule-1/revert') return json({ reverted: 1 })
    return json({ items: [] })
  })
}

test('corrige e limpa categoria sem sair da transação', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions')
  await page.waitForLoadState('networkidle')
  await page.getByText('Padaria Central').first().click()
  const drawer = page.getByRole('dialog', { name: 'Detalhes' })
  // A proveniência fica recolhida nos detalhes técnicos, fora da primeira camada.
  await drawer.getByRole('button', { name: 'Detalhes técnicos' }).click()
  await expect(drawer.getByText('Proveniência da categoria')).toBeVisible()
  await expect(drawer.getByText('Instituição', { exact: true })).toBeVisible()
  await drawer.getByLabel('Categoria', { exact: true }).selectOption('cat-2')
  await drawer.getByRole('button', { name: 'Salvar categoria' }).click()
  await expect(page.getByText('Correção manual').first()).toBeVisible({ timeout: 5_000 })

  await drawer.getByLabel('Categoria', { exact: true }).selectOption('')
  await drawer.getByRole('button', { name: 'Salvar categoria' }).click()
  await expect(drawer.getByText('Correção manual').first()).toBeVisible()
})

test('lote pequeno aplica direto, desfaz e mantém acessibilidade', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Selecionar', exact: true }).click()
  await page
    .getByRole('button', { name: /^Padaria Central/ })
    .first()
    .click()
  await page.getByLabel('Categoria de destino').selectOption('cat-2')
  await page.getByRole('button', { name: 'Aplicar categoria' }).click()
  const dialog = page.getByRole('dialog', { name: 'Aplicação em lote' })
  await expect(dialog.getByText(/Aplicado a 2 lançamentos/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Confirmar/ })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Desfazer' }).click()
  await expect(dialog.getByText(/2 aplicadas/)).toBeVisible()
  await expect(dialog.getByText(/Reversão concluída/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Desfazer' })).toHaveCount(0)
  const audit = await new AxeBuilder({ page: page as never })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
})

test('lote acima de 50 lançamentos exige revisão antes de aplicar', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions')
  await page.waitForLoadState('networkidle')
  let applied = false
  page.on('request', (request) => {
    if (request.url().includes('/category-batches/batch-1/apply')) applied = true
  })
  await page.getByRole('button', { name: 'Selecionar', exact: true }).click()
  await page
    .getByRole('button', { name: /^Padaria Central/ })
    .first()
    .click()
  await page
    .getByRole('button', { name: /Selecionar todos os/ })
    .first()
    .click()
  await page.getByLabel('Categoria de destino').selectOption('cat-2')
  await page.getByRole('button', { name: 'Aplicar categoria' }).click()
  const dialog = page.getByRole('dialog', { name: 'Prévia do lote' })
  await expect(dialog.getByText('Candidatos')).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Confirmar 60 alterações/ })).toBeVisible()
  expect(applied).toBe(false)
})

test('lote de análise ignora e inclui a seleção pela barra', async ({ page }) => {
  await installStub(page)
  await page.goto('/transactions')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Selecionar', exact: true }).click()
  await page
    .getByRole('button', { name: /^Padaria Central/ })
    .first()
    .click()
  await page.getByRole('button', { name: 'Mais ações' }).click()
  await page.getByRole('button', { name: 'Ignorar nas análises' }).click()
  const dialog = page.getByRole('dialog', { name: 'Aplicação em lote' })
  await expect(dialog.getByText(/Estado: ignorar nas análises/)).toBeVisible()
  await expect(dialog.getByText(/Aplicado a 2 lançamentos/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Desfazer' })).toBeVisible({ timeout: 5_000 })
})

test('regra mostra preview e reversão na própria página', async ({ page }) => {
  await installStub(page)
  await page.goto('/categories/rules')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('Padaria', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Testar' }).click()
  await expect(page.getByText('Testar regra em transações')).toBeVisible()
  await expect(page.getByText('Candidatos', { exact: true })).toBeVisible()
  await expect(page.getByText('Conflitos de regra', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Reverter aplicação' }).click()
  await expect(page.getByText(/revertida/)).toBeVisible({ timeout: 5_000 })
})

test('cria, edita prioridade e desativa regra sem novo destino de menu', async ({ page }) => {
  await installStub(page)
  await page.goto('/categories/rules')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Nova regra' }).click()
  const create = page.getByRole('dialog', { name: 'Nova regra' })
  await create.getByLabel('Nome').fill('Regra nova')
  await create.getByLabel('Categoria de destino').selectOption('cat-2')
  await create.getByLabel('Texto da condição').fill('padaria')
  await create.getByRole('button', { name: 'Salvar regra' }).click()
  await expect(page.getByRole('dialog', { name: 'Nova regra' })).toBeHidden({ timeout: 5_000 })

  await page.getByRole('button', { name: 'Editar' }).click()
  const edit = page.getByRole('dialog', { name: 'Editar regra' })
  await edit.getByLabel('Prioridade (0–1000)').fill('700')
  await edit.getByRole('button', { name: 'Salvar regra' }).click()
  await expect(page.getByRole('dialog', { name: 'Editar regra' })).toBeHidden({ timeout: 5_000 })

  const patch = page.waitForRequest(
    (request) =>
      request.url().includes('/categorization-rules/rule-1') && request.method() === 'PATCH',
  )
  await page.getByRole('button', { name: 'Desativar' }).click()
  await patch
  await expect(page.getByRole('button', { name: 'Desativar' })).toBeEnabled()
  const audit = await new AxeBuilder({ page: page as never })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
})

test('gerencia tags em Configurações → Categorias', async ({ page }) => {
  await installStub(page)
  await page.goto('/categories')
  await expect(page.getByRole('heading', { name: 'Tags' })).toBeVisible()
  await expect(page.getByText('café', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Nova tag' }).click()
  await page.getByLabel('Nome').fill('trabalho')
  await page.getByRole('button', { name: 'Criar tag' }).click()

  await expect(page.getByRole('heading', { name: 'Tags' })).toBeVisible()
})
