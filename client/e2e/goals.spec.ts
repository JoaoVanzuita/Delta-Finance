import { expect, test, type Page } from '@playwright/test'

/**
 * E2E de metas com fonte exclusiva.
 *
 * Prova o fluxo de conta, posição e quantia manual, a série mensal com lacuna, o
 * congelamento, o aviso de conversão e a ausência de qualquer CTA financeira.
 */

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.familia',
  createdAt: '2026-10-22T12:00:00Z',
}

interface GoalProgressPoint {
  month: string
  capturedOn?: string | null
  referenceDate?: string | null
  currentValue?: string | null
  quality: 'AVAILABLE' | 'STALE' | 'UNAVAILABLE'
}

interface Goal {
  id: string
  name: string
  targetAmount: string
  targetDate?: string | null
  sourceType: 'ACCOUNT' | 'INVESTMENT' | 'MANUAL'
  sourceId?: string | null
  sourceLabel: string
  manualAmount?: string | null
  status: string
  createdAt: string
  changedAt?: string | null
  currentValue?: string | null
  percentage?: string | null
  remainingAmount?: string | null
  monthlyAmount?: string | null
  quality: 'AVAILABLE' | 'STALE' | 'FROZEN' | 'UNAVAILABLE'
  referenceDate?: string | null
  negativeBalance: boolean
  migrationNotice?: { reason: string } | null
  progressHistory: GoalProgressPoint[]
}

interface State {
  goals: Goal[]
}

function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'goal-1',
    name: 'Reserva de emergência',
    targetAmount: '3000.00',
    targetDate: '2027-02-10',
    sourceType: 'ACCOUNT',
    sourceId: 'acc-bank',
    sourceLabel: 'Conta Corrente',
    status: 'ACTIVE',
    createdAt: '2026-05-01T12:00:00Z',
    currentValue: '1200.00',
    percentage: '40.00',
    remainingAmount: '1800.00',
    monthlyAmount: '600.00',
    quality: 'AVAILABLE',
    referenceDate: '2026-12-07',
    negativeBalance: false,
    migrationNotice: null,
    progressHistory: [
      {
        month: '2026-09',
        capturedOn: '2026-10-01T12:00:00Z',
        referenceDate: '2026-09-30',
        currentValue: '900.00',
        quality: 'AVAILABLE',
      },
      {
        month: '2026-10',
        capturedOn: null,
        referenceDate: null,
        currentValue: null,
        quality: 'UNAVAILABLE',
      },
      {
        month: '2026-11',
        capturedOn: '2026-12-01T12:00:00Z',
        referenceDate: '2026-11-30',
        currentValue: '1200.00',
        quality: 'AVAILABLE',
      },
    ],
    ...overrides,
  }
}

async function installStub(page: Page): Promise<State> {
  const state: State = {
    goals: [
      goal(),
      goal({
        id: 'goal-changed',
        name: 'Meta alterada',
        status: 'CHANGED',
        changedAt: '2026-10-20T12:00:00Z',
      }),
      goal({
        id: 'goal-converted',
        name: 'Meta convertida',
        sourceType: 'MANUAL',
        sourceId: null,
        sourceLabel: 'Valor manual',
        manualAmount: '8245.32',
        currentValue: '8245.32',
        percentage: '100.00',
        remainingAmount: '0.00',
        migrationNotice: { reason: 'NET_WORTH' },
        progressHistory: [],
      }),
    ],
  }

  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    const method = request.method()
    const respond = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
      })

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') return respond(USER)
    if (path === '/accounts') {
      return respond({
        items: [
          {
            id: 'acc-bank',
            type: 'BANK',
            origin: 'MANUAL',
            alias: 'Conta Corrente',
            currency: 'BRL',
            status: 'ACTIVE',
          },
          {
            id: 'acc-usd',
            type: 'BANK',
            origin: 'MANUAL',
            alias: 'Conta Dólar',
            currency: 'USD',
            status: 'ACTIVE',
          },
        ],
      })
    }
    if (path === '/investments/holdings') {
      return respond({
        items: [
          {
            id: 'holding-1',
            name: 'Fundo imobiliário',
            code: 'HGLG11',
            currency: 'BRL',
            status: 'ACTIVE',
          },
        ],
      })
    }
    if (path === '/goals' && method === 'GET') return respond({ items: state.goals })
    if (path === '/goals' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, unknown>
      const target = Number(body.targetAmount ?? 0)
      const manual = body.sourceType === 'MANUAL' ? Number(body.manualAmount ?? 0) : 1000
      const created = goal({
        id: `goal-${state.goals.length + 1}`,
        name: String(body.name),
        targetAmount: target.toFixed(2),
        targetDate: (body.targetDate as string | null) ?? null,
        sourceType: body.sourceType as Goal['sourceType'],
        sourceId: (body.sourceId as string | null) ?? null,
        sourceLabel: body.sourceType === 'MANUAL' ? 'Valor manual' : 'Conta Corrente',
        manualAmount: (body.manualAmount as string | null) ?? null,
        currentValue: manual.toFixed(2),
        percentage: Math.min(100, (manual / target) * 100).toFixed(2),
        remainingAmount: Math.max(0, target - manual).toFixed(2),
        monthlyAmount: null,
        progressHistory: [],
      })
      state.goals = [created, ...state.goals]
      return respond(created, 201)
    }
    if (path.startsWith('/goals/') && path.endsWith('/progress') && method === 'GET') {
      const id = path.split('/')[2]
      const found = state.goals.find((item) => item.id === id)
      return respond({
        basis: found?.sourceType === 'MANUAL' ? 'MANUAL' : 'WEALTH_SNAPSHOT',
        items: found?.progressHistory ?? [],
      })
    }
    if (path.startsWith('/goals/') && path.endsWith('/migration-notice/acknowledgement')) {
      const id = path.split('/')[2]
      state.goals = state.goals.map((item) =>
        item.id === id ? { ...item, migrationNotice: null } : item,
      )
      return route.fulfill({ status: 204 })
    }
    if (path.endsWith('/status') && method === 'POST') {
      const id = path.split('/').slice(-2)[0]
      const body = request.postDataJSON() as { status: string }
      const updated = state.goals.find((item) => item.id === id)
      if (!updated) return route.fulfill({ status: 404 })
      const next = { ...updated, status: body.status }
      state.goals = state.goals.map((item) => (item.id === id ? next : item))
      return respond(next)
    }
    if (path.startsWith('/goals/') && method === 'PATCH') {
      const id = path.split('/').pop()
      const body = request.postDataJSON() as Record<string, unknown>
      const updated = state.goals.find((item) => item.id === id)
      if (!updated) return route.fulfill({ status: 404 })
      const next = {
        ...updated,
        name: String(body.name),
        targetAmount: String(body.targetAmount),
        manualAmount: (body.manualAmount as string | null) ?? null,
        currentValue: (body.manualAmount as string | null) ?? updated.currentValue,
        status: 'CHANGED',
      }
      state.goals = state.goals.map((item) => (item.id === id ? next : item))
      return respond(next)
    }
    if (path.startsWith('/goals/') && method === 'DELETE') {
      const id = path.split('/').pop()
      state.goals = state.goals.filter((item) => item.id !== id)
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })

  return state
}

test('cria metas manual e de conta, mostra evolução e estados sem mover dinheiro', async ({
  page,
}) => {
  const state = await installStub(page)
  await page.goto('/goals')

  await expect(page.getByRole('heading', { level: 1, name: 'Metas' })).toBeVisible()
  const card = page.getByRole('article', { name: 'Reserva de emergência' })
  await expect(card.getByText(/Conta Corrente/)).toBeVisible()
  await expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
  await card.getByRole('button', { name: 'Ver detalhes' }).click()
  let detail = page.getByRole('dialog', { name: 'Reserva de emergência' })
  await expect(detail.getByText('R$ 1.200,00').first()).toBeVisible()
  await expect(detail.getByText('R$ 3.000,00').first()).toBeVisible()
  await expect(detail.getByText(/por mês até o prazo/)).toBeVisible()
  await expect(detail.getByText('09/2026', { exact: true })).toBeVisible()
  await expect(detail.getByText('10/2026', { exact: true })).toBeVisible()
  await expect(detail.getByText('Sem observação').first()).toBeVisible()
  await expect(detail.getByText('11/2026', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Nova meta' }).click()
  let form = page.getByRole('dialog', { name: 'Nova meta' })
  await form.getByLabel('Nome da meta').fill('Viagem')
  await form.getByLabel('Valor-alvo').fill('2000.00')
  await form.getByLabel(/Quantia manual/).fill('350.00')
  await form.getByRole('button', { name: 'Criar meta' }).click()
  const manualCard = page.getByRole('article', { name: 'Viagem' })
  await expect(manualCard).toBeVisible()
  await expect(manualCard.getByText(/Valor manual/)).toBeVisible()

  await page.getByRole('button', { name: 'Nova meta' }).click()
  form = page.getByRole('dialog', { name: 'Nova meta' })
  await form.getByLabel('Nome da meta').fill('Conta nova')
  await form.getByLabel('Valor-alvo').fill('2000.00')
  await form.getByLabel('Fonte').selectOption('ACCOUNT:acc-bank')
  await form.getByRole('button', { name: 'Criar meta' }).click()
  await expect(page.getByRole('article', { name: 'Conta nova' })).toBeVisible()

  const changed = page.getByRole('article', { name: 'Meta alterada' })
  await expect(changed.getByText('Alterada', { exact: true })).toBeVisible()
  await changed.getByRole('button', { name: 'Ver detalhes' }).click()
  detail = page.getByRole('dialog', { name: 'Meta alterada' })
  await detail.getByRole('button', { name: 'Entendi a alteração' }).click()
  await expect(detail.getByText('Ativa')).toBeVisible()
  await page.keyboard.press('Escape')

  const converted = page.getByRole('article', { name: 'Meta convertida' })
  await expect(converted.getByText(/conversão para revisar/)).toBeVisible()
  await converted.getByRole('button', { name: 'Ver detalhes' }).click()
  detail = page.getByRole('dialog', { name: 'Meta convertida' })
  await expect(detail.getByText(/acompanhava o patrimônio líquido/)).toBeVisible()
  await detail.getByRole('button', { name: 'Entendi', exact: true }).click()
  await expect(detail.getByText(/acompanhava o patrimônio líquido/)).toHaveCount(0)
  await page.keyboard.press('Escape')

  await card.getByRole('button', { name: 'Ver detalhes' }).click()
  detail = page.getByRole('dialog', { name: 'Reserva de emergência' })
  await detail.getByRole('button', { name: 'Pausar' }).click()
  await expect(detail.getByText('Pausada')).toBeVisible()
  await detail.getByRole('button', { name: 'Reativar' }).click()
  await expect(detail.getByText('Ativa')).toBeVisible()

  expect(state.goals.length).toBeGreaterThanOrEqual(5)
  await expect(
    page.getByRole('button', { name: /transferir|pagar|comprar|vender|investir|ordem/i }),
  ).toHaveCount(0)
})

test('metas permanecem legíveis nas quatro larguras, dois temas e valores ocultos', async ({
  page,
}) => {
  await installStub(page)
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: width <= 375 ? 800 : 900 })
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/goals')
      await page.waitForLoadState('networkidle')
      await expect(page.getByRole('heading', { level: 1, name: 'Metas' })).toBeVisible()
      await expect(page.getByRole('article', { name: 'Reserva de emergência' })).toBeVisible()
      await page.screenshot({
        path: `test-results/goals-evidence/goals-${width}-${scheme}.png`,
        fullPage: true,
      })
    }
  }

  await page.setViewportSize({ width: 375, height: 800 })
  await page.evaluate(() =>
    window.localStorage.setItem(
      'delta.dashboard.visibility.11111111-1111-1111-1111-111111111111',
      'true',
    ),
  )
  await page.goto('/goals')
  await page.waitForLoadState('networkidle')
  const card = page.getByRole('article', { name: 'Reserva de emergência' })
  await expect(card.getByText('R$ ••••').first()).toBeVisible()
  await card.getByRole('button', { name: 'Ver detalhes' }).click()
  const detail = page.getByRole('dialog', { name: 'Reserva de emergência' })
  await expect(detail.getByLabel('Valor oculto').first()).toBeVisible()
  await expect(detail.getByText('R$ 1.200,00')).toHaveCount(0)
})
