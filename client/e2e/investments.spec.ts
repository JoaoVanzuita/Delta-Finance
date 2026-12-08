import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * E2E do dashboard de investimentos com stub de API.
 *
 * Prova resumo, alocação, cobertura, filtros, proventos e CRUD manual, sem
 * recomendação de compra/venda/alocação e sem cotação em tempo real.
 */

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.familia',
  createdAt: '2026-10-22T12:00:00Z',
}

const TODAY = '2026-10-27'

const HOLDINGS = [
  {
    id: 'holding-1',
    connectionId: 'connection-1',
    name: 'FII Alfa',
    code: 'AAAA11',
    isin: 'BRAAAA',
    type: 'EQUITY',
    subtype: 'STOCK',
    assetClass: 'FII',
    classificationSource: 'CODE_HEURISTIC',
    status: 'ACTIVE',
    currency: 'BRL',
    quantity: '10',
    unitValue: '100.00',
    amount: '1000.00',
    balance: '1000.00',
    amountOriginal: null,
    amountProfit: null,
    amountWithdrawal: '1000.00',
    taxes: null,
    taxes2: null,
    rate: null,
    rateType: null,
    fixedAnnualRate: null,
    lastMonthRate: null,
    annualRate: null,
    lastTwelveMonthsRate: null,
    referenceDate: TODAY,
    purchaseDate: null,
    dueDate: null,
    gracePeriodDate: null,
    providerUpdatedAt: '2026-10-27T12:00:00Z',
    syncedAt: '2026-10-27T12:00:00Z',
    unavailableAt: null,
    manualCostBasis: null,
    costBasis: null,
    costBasisSource: 'UNAVAILABLE',
    incomeTotal: '12.50',
    estimatedProfit: null,
    estimatedReturnPercentage: null,
    userAssetClass: null,
    profitSource: 'UNAVAILABLE',
    stale: false,
  },
  {
    id: 'holding-2',
    connectionId: 'connection-1',
    name: 'FII Beta',
    code: 'BBBB11',
    isin: 'BRBBBB',
    type: 'EQUITY',
    subtype: 'STOCK',
    assetClass: 'FII',
    classificationSource: 'CODE_HEURISTIC',
    status: 'ACTIVE',
    currency: 'BRL',
    quantity: '5',
    unitValue: '100.00',
    amount: '500.00',
    balance: '500.00',
    amountOriginal: '450.00',
    amountProfit: '50.00',
    amountWithdrawal: '500.00',
    taxes: null,
    taxes2: null,
    rate: null,
    rateType: null,
    fixedAnnualRate: null,
    lastMonthRate: null,
    annualRate: null,
    lastTwelveMonthsRate: null,
    referenceDate: TODAY,
    purchaseDate: null,
    dueDate: null,
    gracePeriodDate: null,
    providerUpdatedAt: '2026-10-27T12:00:00Z',
    syncedAt: '2026-10-27T12:00:00Z',
    unavailableAt: null,
    manualCostBasis: null,
    costBasis: '450.00',
    costBasisSource: 'PROVIDER',
    incomeTotal: '0.00',
    estimatedProfit: '50.00',
    estimatedReturnPercentage: '11.11',
    userAssetClass: null,
    profitSource: 'PROVIDER',
    stale: false,
  },
  {
    id: 'holding-3',
    connectionId: 'connection-1',
    name: 'FII Gama',
    code: 'CCCC11',
    isin: 'BRCCCC',
    type: 'EQUITY',
    subtype: 'STOCK',
    assetClass: 'FII',
    classificationSource: 'CODE_HEURISTIC',
    status: 'CLOSED',
    currency: 'BRL',
    quantity: '0',
    unitValue: '0',
    amount: '0',
    balance: '0',
    amountOriginal: null,
    amountProfit: null,
    amountWithdrawal: '0',
    taxes: null,
    taxes2: null,
    rate: null,
    rateType: null,
    fixedAnnualRate: null,
    lastMonthRate: null,
    annualRate: null,
    lastTwelveMonthsRate: null,
    referenceDate: TODAY,
    purchaseDate: null,
    dueDate: null,
    gracePeriodDate: null,
    providerUpdatedAt: '2026-10-27T12:00:00Z',
    syncedAt: '2026-10-27T12:00:00Z',
    unavailableAt: null,
    manualCostBasis: null,
    costBasis: null,
    costBasisSource: 'UNAVAILABLE',
    incomeTotal: '0.00',
    estimatedProfit: null,
    estimatedReturnPercentage: null,
    userAssetClass: null,
    profitSource: 'UNAVAILABLE',
    stale: false,
  },
]

const OVERVIEW: Record<string, unknown> = {
  referenceDate: TODAY,
  providerValue: '1500.00',
  totalValue: '1500.00',
  activeCount: 2,
  closedCount: 1,
  unavailableCount: 0,
  incomeLast12Months: '12.50',
  incomeSource: 'PROVIDER',
  profitReported: '50.00',
  profitCoverageCount: 1,
  estimatedProfit: '50.00',
  estimatedProfitCoverageCount: 1,
  lastSyncedAt: '2026-10-27T12:00:00Z',
  stale: false,
  allocation: [{ assetClass: 'FII', value: '1500.00', count: 2, percentage: '100.00' }],
  coverage: [
    {
      connectionId: 'connection-1',
      scope: 'AVAILABLE',
      resourceCount: 2,
      availableResourceCount: 2,
      pendingResourceCount: 0,
      unavailableResourceCount: 0,
      resourcesCollectedAt: '2026-10-27T12:00:00Z',
      lastSyncedAt: '2026-10-27T12:00:00Z',
      errorCode: null,
    },
    {
      connectionId: 'connection-2',
      scope: 'NOT_SHARED',
      resourceCount: 0,
      availableResourceCount: 0,
      pendingResourceCount: 0,
      unavailableResourceCount: 0,
      resourcesCollectedAt: '2026-10-27T12:00:00Z',
      lastSyncedAt: '2026-10-27T12:00:00Z',
      errorCode: null,
    },
  ],
}

const INCOME = {
  from: '2025-10-27',
  to: TODAY,
  total: '12.50',
  source: 'PROVIDER',
  byMonth: [{ month: '2026-10', amount: '12.50', count: 1 }],
  byAsset: [
    {
      investmentId: 'holding-1',
      investmentName: 'FII Alfa',
      code: 'AAAA11',
      amount: '12.50',
      count: 1,
      sharePercent: '100.0',
    },
  ],
  items: [
    {
      id: null,
      date: '2026-10-26',
      investmentId: 'holding-1',
      investmentName: 'FII Alfa',
      code: 'AAAA11',
      type: 'EQUITY',
      incomeType: 'INTEREST',
      amount: '12.50',
      description: 'Rendimento',
      source: 'PROVIDER',
      editable: false,
    },
  ],
}

/** Série de rendimento com mês completo, parcial e sem referência inicial. */
const RETURNS = {
  from: '2026-09',
  to: '2026-10',
  assetClass: null,
  currency: 'BRL',
  preference: null,
  months: [
    {
      month: '2026-09',
      startDate: '2026-08-31',
      endDate: '2026-09-30',
      throughToday: false,
      startValue: '50000.00',
      endValue: '50400.00',
      netApplied: '0.00',
      income: '400.00',
      appreciation: '0.00',
      gain: '400.00',
      rate: '0.800000',
      reference: null,
      differencePp: null,
      quality: 'COMPLETE',
      reasons: [],
    },
    {
      month: '2026-10',
      startDate: '2026-09-30',
      endDate: TODAY,
      throughToday: true,
      startValue: '50400.00',
      endValue: '50400.00',
      netApplied: '0.00',
      income: '400.00',
      appreciation: '0.00',
      gain: '400.00',
      rate: '0.800000',
      reference: null,
      differencePp: null,
      quality: 'PARTIAL',
      reasons: ['PARTIAL_PERIOD', 'FOREIGN_CURRENCY'],
    },
  ],
  accumulated: { from: '2026-09', to: '2026-10', rate: '0.800000', quality: 'PARTIAL' },
}

/** Proventos sintéticos com as três origens e um manual marcado pelo servidor. */
const BANK_INCOME = {
  ...INCOME,
  total: '100.60',
  source: 'MIXED',
  byMonth: [{ month: '2026-10', amount: '100.60', count: 3 }],
  byAsset: [
    {
      investmentId: 'holding-2',
      investmentName: 'FII Beta',
      code: 'BBBB11',
      amount: '88.10',
      count: 2,
      sharePercent: '87.6',
    },
    {
      investmentId: 'holding-1',
      investmentName: 'FII Alfa',
      code: 'AAAA11',
      amount: '12.50',
      count: 1,
      sharePercent: '12.4',
    },
  ],
  items: [
    ...INCOME.items,
    {
      id: 'manual-duplicado',
      date: '2026-10-18',
      investmentId: 'holding-2',
      investmentName: 'FII Beta',
      code: 'BBBB11',
      type: 'EQUITY',
      incomeType: 'RENT',
      amount: '45.00',
      description: null,
      source: 'MANUAL',
      editable: true,
      transactionId: null,
      possibleDuplicate: { transactionId: 'tx-beta', date: '2026-10-16', amount: '43.10' },
    },
    {
      id: null,
      date: '2026-10-16',
      investmentId: 'holding-2',
      investmentName: 'FII Beta',
      code: 'BBBB11',
      type: 'EQUITY',
      incomeType: 'RENT',
      amount: '43.10',
      description: null,
      source: 'BANK',
      editable: false,
      transactionId: 'tx-beta',
      possibleDuplicate: null,
    },
  ],
}

const BANK_TRANSACTION = {
  id: 'tx-beta',
  accountId: 'account-1',
  source: 'IMPORTED',
  status: 'POSTED',
  type: 'CREDIT',
  amount: '43.10',
  currency: 'BRL',
  postedOn: '2026-10-16',
  description: 'RENDIMENTOS BBBB11',
  categoryName: 'Rendimentos',
  editedFields: [],
}

interface Holding {
  id: string
  name?: string | null
  code?: string | null
  type: string
  status: string
  assetClass: string
  classificationSource: string
  balance?: string | null
  amountOriginal?: string | null
  incomeTotal?: string | null
  manualCostBasis?: string | null
  costBasis?: string | null
  costBasisSource?: string
  estimatedProfit?: string | null
  estimatedReturnPercentage?: string | null
  userAssetClass?: string | null
  unavailableAt?: string | null
  [key: string]: unknown
}

interface Overrides {
  readonly overview?: typeof OVERVIEW
  readonly holdings?: typeof HOLDINGS
  readonly income?: typeof INCOME
  readonly suggestions?: {
    items: Array<{
      connectionId: string
      accounts: Array<{ accountId: string; displayName: string }>
    }>
  }
}

async function installStub(page: Page, overrides: Overrides = {}): Promise<void> {
  const overview = overrides.overview ?? OVERVIEW
  let holdings: Holding[] = (overrides.holdings ?? HOLDINGS).map((holding) => ({
    ...holding,
  }))
  const baseIncome = overrides.income ?? INCOME
  const baseItems: Array<Record<string, unknown>> = baseIncome.items
  const importedItems = baseItems.filter((item) => item.source !== 'MANUAL')
  let manualIncomes: Array<Record<string, unknown>> = baseItems.filter(
    (item) => item.source === 'MANUAL',
  )
  let preference: { referenceLabel: string; referenceMonthlyRate: string } | null = null
  let perimeterConfirmed = false

  function currentReturns() {
    const reference = preference?.referenceMonthlyRate ?? null
    return {
      ...RETURNS,
      preference,
      months: RETURNS.months.map((month) => ({
        ...month,
        reference,
        differencePp:
          reference == null || month.rate == null
            ? null
            : (Number(month.rate) - Number(reference)).toFixed(6),
      })),
    }
  }

  function currentIncome() {
    const items = [...importedItems, ...manualIncomes].sort((left, right) =>
      String(right.date).localeCompare(String(left.date)),
    )
    const total = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
    const months = new Map<string, { amount: number; count: number }>()
    for (const item of items) {
      const month = String(item.date).slice(0, 7)
      const entry = months.get(month) ?? { amount: 0, count: 0 }
      entry.amount += Number(item.amount) || 0
      entry.count += 1
      months.set(month, entry)
    }
    const sources = [...new Set(items.map((item) => String(item.source)))]
    return {
      ...baseIncome,
      total: total.toFixed(2),
      source: sources.length > 1 ? 'MIXED' : (sources[0] ?? 'UNAVAILABLE'),
      byMonth: [...months.entries()].map(([month, entry]) => ({
        month,
        amount: entry.amount.toFixed(2),
        count: entry.count,
      })),
      items,
    }
  }

  function targetFor(body: Record<string, string>) {
    if (body.providerInvestmentId) {
      const holding = holdings.find((item) => item.id === body.providerInvestmentId)
      if (!holding) return null
      return {
        targetId: holding.id,
        targetName: holding.name ?? 'Posição importada',
        targetCode: holding.code ?? null,
        type: holding.type,
      }
    }
    return null
  }

  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    const method = request.method()

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(USER),
      })
    }
    if (path === '/wealth/history' || path === '/investments/history') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    }
    if (path === '/investments/overview') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(overview),
      })
    }
    if (path === '/investments/returns') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(currentReturns()),
      })
    }
    if (path === '/investments/preferences' && method === 'PUT') {
      const body = request.postDataJSON() as Record<string, string>
      const label = String(body.referenceLabel ?? '').trim()
      const rate = Number(String(body.referenceMonthlyRate ?? '').replace(',', '.'))
      if (!label || Number.isNaN(rate)) return route.fulfill({ status: 422, body: '{}' })
      preference = { referenceLabel: label, referenceMonthlyRate: rate.toFixed(6) }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(preference),
      })
    }
    if (path === '/investments/perimeter-suggestions') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          perimeterConfirmed ? { items: [] } : (overrides.suggestions ?? { items: [] }),
        ),
      })
    }
    if (path.startsWith('/accounts/') && path.endsWith('/investment') && method === 'PUT') {
      perimeterConfirmed = true
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: path.split('/')[2] }),
      })
    }
    if (path === '/investments/income' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(currentIncome()),
      })
    }
    if (path === '/investments/income' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, string>
      const target = targetFor(body)
      if (!target) return route.fulfill({ status: 422, body: '{}' })
      const created = {
        id: `income-${manualIncomes.length + 1}`,
        date: body.incomeDate ?? '2026-10-27',
        investmentId: target.targetId,
        investmentName: target.targetName,
        code: target.targetCode,
        type: target.type,
        incomeType: body.incomeType ?? 'OTHER',
        amount: body.amount ?? '0.00',
        description: body.description ?? null,
        source: 'MANUAL',
        editable: true,
      }
      manualIncomes = [created, ...manualIncomes]
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(created),
      })
    }
    if (path.startsWith('/investments/income/') && method === 'PATCH') {
      const id = path.split('/').pop()
      const body = request.postDataJSON() as Record<string, string>
      const target = targetFor(body)
      const existing = manualIncomes.find((item) => item.id === id)
      if (!target || !existing) return route.fulfill({ status: 404, body: '{}' })
      const updated = {
        ...existing,
        investmentId: target.targetId,
        investmentName: target.targetName,
        code: target.targetCode,
        type: target.type,
        incomeType: body.incomeType ?? existing.incomeType,
        date: body.incomeDate ?? existing.date,
        amount: body.amount ?? existing.amount,
        description: body.description ?? existing.description,
      }
      manualIncomes = manualIncomes.map((item) => (item.id === id ? updated : item))
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(updated),
      })
    }
    if (path.startsWith('/investments/income/') && method === 'DELETE') {
      const id = path.split('/').pop()
      manualIncomes = manualIncomes.filter((item) => item.id !== id)
      return route.fulfill({ status: 204 })
    }
    if (path === '/transactions/tx-beta') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(BANK_TRANSACTION),
      })
    }
    if (path === '/transactions/tx-beta/category-history' || path === '/transactions') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], hasMore: false, total: null, coverage: null }),
      })
    }
    if (path === '/accounts' || path === '/categories') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [] }),
      })
    }
    if (path === '/investments/holdings') {
      const status = url.searchParams.get('status') ?? 'ALL'
      const filtered = holdings.filter((holding) => {
        if (status === 'ALL') return true
        if (status === 'ACTIVE') return holding.status !== 'CLOSED' && holding.unavailableAt == null
        if (status === 'CLOSED') return holding.status === 'CLOSED'
        if (status === 'UNAVAILABLE') return holding.unavailableAt != null
        return holding.status === status
      })
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: filtered }),
      })
    }
    if (
      path.startsWith('/investments/holdings/') &&
      path.endsWith('/cost-basis') &&
      method === 'PATCH'
    ) {
      const id = path.split('/')[3]
      const body = request.postDataJSON() as Record<string, string | null>
      const holding = holdings.find((item) => item.id === id)
      if (!holding) return route.fulfill({ status: 404, body: '{}' })
      const manual =
        body.costBasis && String(body.costBasis).trim() !== '' ? Number(body.costBasis) : null
      const provider = holding.amountOriginal == null ? null : Number(holding.amountOriginal)
      const cost = manual ?? provider
      const balance = Number(holding.balance) || 0
      const income = Number(holding.incomeTotal) || 0
      const profit = cost == null ? null : balance + income - cost
      const updated = {
        ...holding,
        manualCostBasis: manual == null ? null : manual.toFixed(2),
        costBasis: cost == null ? null : cost.toFixed(2),
        costBasisSource: manual != null ? 'MANUAL' : provider != null ? 'PROVIDER' : 'UNAVAILABLE',
        estimatedProfit: profit == null ? null : profit.toFixed(2),
        estimatedReturnPercentage:
          profit == null || cost == null || cost <= 0 ? null : ((profit / cost) * 100).toFixed(2),
      }
      holdings = holdings.map((item) => (item.id === id ? updated : item))
      return route.fulfill({ status: 204 })
    }
    if (
      path.startsWith('/investments/holdings/') &&
      path.endsWith('/asset-class') &&
      method === 'PATCH'
    ) {
      const id = path.split('/')[3]
      const body = request.postDataJSON() as Record<string, string | null>
      const holding = holdings.find((item) => item.id === id)
      if (!holding) return route.fulfill({ status: 404, body: '{}' })
      const assetClass = body.assetClass ? String(body.assetClass) : null
      const updated = {
        ...holding,
        userAssetClass: assetClass,
        assetClass: assetClass ?? holding.assetClass,
        classificationSource: assetClass ? 'USER' : holding.classificationSource,
      }
      holdings = holdings.map((item) => (item.id === id ? updated : item))
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })
}

test('mostra resumo, filtros e proventos sem recomendação', async ({ page }) => {
  await installStub(page)
  await page.goto('/investments')

  await expect(page.getByRole('heading', { level: 1, name: 'Investimentos' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Rendimento do mês' })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Dados compartilhados da importação' }),
  ).toBeVisible()
  await expect(page.getByText('0,80% no mês').first()).toBeVisible()

  // Quatro abas, na ordem fixa: a aba Aportes deixou de existir na F21.
  await expect(page.getByRole('tab')).toHaveText(['Rendimento', 'Resumo', 'Posições', 'Proventos'])
  await expect(page.getByText('Aplicado no mês')).toBeVisible()

  // Link antigo com a aba removida abre Rendimento.
  await page.goto('/investments?tab=contributions')
  await expect(page.getByRole('tab', { name: 'Rendimento' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(page).not.toHaveURL(/tab=contributions/)
  await expect(page.getByRole('tab', { name: 'Aportes' })).toHaveCount(0)

  await page.getByRole('tab', { name: 'Resumo' }).click()
  await expect(page.getByText('R$ 1.500,00').first()).toBeVisible()

  await page.getByRole('tab', { name: 'Posições' }).click()
  await expect(page).toHaveURL(/tab=positions/)
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Posições' })).toHaveAttribute('aria-selected', 'true')
  const holdings = page.getByRole('region', { name: 'Posições importadas' })
  await expect(holdings.getByText('FII Alfa')).toBeVisible()
  await expect(holdings.getByText('FII Gama')).toHaveCount(0)
  await page.getByLabel('Buscar').fill('Beta')
  await expect(holdings.getByText('FII Beta')).toBeVisible()
  await expect(holdings.getByText('FII Alfa')).toHaveCount(0)
  await page.getByLabel('Buscar').fill('')
  await page.getByLabel('Situação').selectOption('CLOSED')
  await expect(holdings.getByText('FII Gama')).toBeVisible()

  await page.getByRole('tab', { name: 'Proventos' }).click()
  await expect(page).toHaveURL(/tab=income/)
  const income = page.getByRole('region', { name: 'Proventos' })
  await expect(income.getByText(/R\$\s*12,50/).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /comprar|vender|investir agora/i })).toHaveCount(0)
})

test('registra provento manual e custo informado', async ({ page }) => {
  await installStub(page)
  await page.goto('/investments')

  await expect(page.getByRole('heading', { level: 1, name: 'Investimentos' })).toBeVisible()
  await page.getByRole('tab', { name: 'Proventos' }).click()
  await expect(page).toHaveURL(/tab=income/)
  const income = page.getByRole('region', { name: 'Proventos' })
  await income.getByRole('button', { name: 'Registrar provento' }).click()
  const incomeDialog = page.getByRole('dialog', { name: 'Registrar provento manual' })
  await incomeDialog.getByLabel('Posição').selectOption({ label: 'FII Alfa (AAAA11)' })
  await incomeDialog.getByLabel('Valor (BRL)').fill('7.50')
  await incomeDialog.getByLabel('Descrição (opcional)').fill('Dividendo manual')
  await incomeDialog.getByRole('button', { name: 'Registrar provento' }).click()

  await expect(income.getByRole('cell', { name: 'Dividendo' })).toBeVisible()
  await expect(income.getByText('R$ 20,00').first()).toBeVisible()

  await page.getByRole('tab', { name: 'Posições' }).click()
  const card = page.getByRole('listitem').filter({ hasText: 'FII Alfa' })
  await card.getByRole('button', { name: 'Ver detalhes' }).click()
  const holdingDialog = page.getByRole('dialog', { name: 'FII Alfa' })
  await holdingDialog.getByLabel('Custo informado (BRL)').fill('900.00')
  await holdingDialog.getByRole('button', { name: 'Salvar custo' }).click()
  await expect(holdingDialog.getByText('Custo informado atualizado.')).toBeVisible()
  await expect(card.getByText('R$ 112,50')).toBeVisible()
})

test('mostra o período quando não há proventos', async ({ page }) => {
  await installStub(page, {
    overview: {
      ...OVERVIEW,
      providerValue: '0.00',
      totalValue: '0.00',
      activeCount: 0,
      closedCount: 0,
      incomeLast12Months: '0.00',
      incomeSource: 'UNAVAILABLE',
      profitReported: null,
      profitCoverageCount: 0,
      allocation: [],
      coverage: [],
    },
    holdings: [],
    income: {
      ...INCOME,
      total: '0.00',
      source: 'UNAVAILABLE',
      byMonth: [],
      byAsset: [],
      items: [],
    },
  })
  await page.goto('/investments')

  await expect(
    page.getByText('Dados compartilhados de investimentos não informados').first(),
  ).toBeVisible()
  await page.getByRole('tab', { name: 'Proventos' }).click()
  await expect(page.getByText('Nenhum provento entre 27/10/2025 e 27/10/2026.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Posições manuais' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /importar/i })).toHaveCount(0)
})

async function expectNoViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page: page as never })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations.map((violation) => violation.id)).toEqual([])
}

for (const width of [375, 768, 1280]) {
  test(`proventos de conta: origem, lançamento e retorno em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await installStub(page, {
      overview: { ...OVERVIEW, incomeLast12Months: '100.60', incomeSource: 'MIXED' },
      income: BANK_INCOME as unknown as typeof INCOME,
    })
    await page.goto('/investments')

    await expect(page.getByRole('heading', { name: 'Rendimento do mês' })).toBeVisible()
    await page.getByRole('tab', { name: 'Resumo' }).click()
    await expect(page.getByText('Mais de uma origem')).toBeVisible()
    await page.getByRole('tab', { name: 'Proventos' }).click()
    const income = page.getByRole('region', { name: 'Proventos', exact: true })
    await expect(income.getByText('Possível duplicidade').filter({ visible: true })).toBeVisible()
    const link = income
      .getByRole('link', { name: 'Abrir lançamento de BBBB11 de 16/10/2026' })
      .filter({ visible: true })
    await expect(link).toBeVisible()
    await expectNoViolations(page)
    await page.screenshot({
      path: test.info().outputPath(`proventos-${width}.png`),
      fullPage: true,
    })
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)

    // Somente teclado: abrir o lançamento e voltar para a aba.
    await link.focus()
    await expect(link).toBeFocused()
    await page.keyboard.press('Enter')
    const detail = page.getByRole('dialog', { name: 'Detalhes da transação' })
    await expect(detail.getByText('RENDIMENTOS BBBB11').first()).toBeVisible()
    const back = detail.getByRole('link', { name: 'Voltar para Investimentos' })
    await expectNoViolations(page)
    await back.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/investments\?tab=income$/)
    await expect(page.getByRole('tab', { name: 'Proventos' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })
}

test('salva referência pessoal e mostra a diferença em pontos percentuais', async ({ page }) => {
  await installStub(page)
  await page.goto('/investments')

  await expect(page.getByRole('heading', { name: 'Rendimento do mês' })).toBeVisible()
  await expect(page.getByText('Sem referência pessoal cadastrada.')).toBeVisible()
  await page.getByLabel('Rótulo').fill('Cofrinho')
  await page.getByLabel('Taxa mensal (% a.m.)').fill('0,80')
  await page.getByRole('button', { name: 'Salvar referência' }).click()

  await expect(page.getByText(/0,00 p\.p\. vs\. referência/).first()).toBeVisible()
  await expect(page.getByLabel('Rótulo')).toHaveValue('Cofrinho')
})

test('confirma a conta sugerida e remove a pergunta da conexão', async ({ page }) => {
  await installStub(page, {
    suggestions: {
      items: [
        {
          connectionId: 'connection-1',
          accounts: [
            { accountId: 'account-bank-1', displayName: 'Conta Corrente Alfa' },
            { accountId: 'account-bank-2', displayName: 'Conta Investimento Alfa' },
          ],
        },
        {
          connectionId: 'connection-2',
          accounts: [{ accountId: 'account-bank-3', displayName: 'Conta Beta' }],
        },
      ],
    },
  })
  await page.goto('/investments')

  const prompt = page.getByRole('region', {
    name: 'Qual conta é a sua conta de investimento?',
  })
  await expect(prompt).toBeVisible()
  await expect(prompt.getByText('Conta Corrente Alfa')).toBeVisible()
  await expect(prompt.getByText('Conta Investimento Alfa')).toBeVisible()
  await prompt.getByRole('radio').first().check()
  await prompt.getByRole('button', { name: 'Confirmar conta' }).first().click()

  await expect(prompt).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Rendimento do mês' })).toBeVisible()
})

for (const width of [320, 375, 768, 1280]) {
  test(`rendimento acessível e sem overflow em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await installStub(page)
    await page.goto('/investments')

    await expect(page.getByRole('heading', { name: 'Rendimento do mês' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Rendimento por mês' })).toBeVisible()
    await expect(page.getByText('0,80% no mês').first()).toBeVisible()
    await expectNoViolations(page)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    await page.screenshot({
      path: test.info().outputPath(`rendimento-${width}.png`),
      fullPage: true,
    })
  })
}
