/**
 * Handler de API (mock) que serve o banco de dados de teste via `page.route`.
 *
 * Instala o cookie CSRF e intercepta todas as chamadas à API (`/api/v1`),
 * devolvendo os dados do `Db`. Segue o padrão dos specs e2e existentes, mas
 * centraliza as rotas de todos os domínios para percorrer a aplicação inteira.
 */
import type { Page, Route } from '@playwright/test'

import type { Db } from './db'
import { seedDb } from './db'
import { createRecurringMock } from './recurringMock'

function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })
}

function noContent(route: Route): Promise<void> {
  return route.fulfill({ status: 204 })
}

function problem(route: Route, status: number, code: string, detail: string): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({
      type: `urn:delta-finance:error:${code.toLowerCase()}`,
      title: status >= 500 ? 'Service Unavailable' : 'Bad Request',
      status,
      code,
      detail,
      requestId: 'req-screenshot',
    }),
  })
}

function matches(path: string, patterns: readonly string[] | undefined): boolean {
  return Boolean(patterns?.some((pattern) => path === pattern || path.startsWith(`${pattern}/`)))
}

export interface MockApiOptions {
  readonly delayMs?: number
  /** Rotas que devem responder com atraso (estado de carregamento). */
  readonly delayPaths?: readonly string[]
  /** Rotas que devem responder com erro controlado (estado de erro). */
  readonly failPaths?: readonly string[]
  /** `false` simula visitante sem sessão. */
  readonly authenticated?: boolean
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const FIXTURE_TODAY = '2026-10-27'

function notFound(route: Route): Promise<void> {
  return json(route, 404, {
    type: 'urn:delta-finance:error:not_found',
    title: 'Not Found',
    status: 404,
    code: 'NOT_FOUND',
    detail: 'Não encontrado.',
  })
}

/** Lote sintético da F04 usado nos testes e2e. */
function screenshotBatch(db: Db) {
  const sample = db.transactions.slice(0, 2).map((transaction) => ({
    transactionId: transaction.id,
    description: transaction.description,
    accountName:
      db.accounts.find((account) => account.id === transaction.accountId)?.alias ?? 'Conta',
    amount: transaction.amount,
    currency: transaction.currency,
    status: transaction.status,
    type: transaction.type,
    postedOn: transaction.postedOn,
    result: 'PENDING',
    previousCategorySource: transaction.categorySource ?? 'PROVIDER',
  }))
  return {
    id: 'batch-1',
    mode: 'SELECTION',
    status: 'PREVIEW',
    categoryId: db.categories[0]?.id ?? 'cat-1',
    categoryName: db.categories[0]?.name ?? 'Categoria',
    candidateCount: db.transactions.length,
    affectedCount: Math.max(0, db.transactions.length - 1),
    protectedCount: db.transactions.length > 0 ? 1 : 0,
    overrideCount: 1,
    incompatibleCount: 0,
    appliedCount: 0,
    failedCount: 0,
    previewExpiresAt: '2026-11-24T23:59:59Z',
    currencies: [{ key: 'BRL', count: db.transactions.length, total: '2500.00' }],
    statuses: [{ key: 'POSTED', count: db.transactions.length }],
    types: [{ key: 'DEBIT', count: db.transactions.length }],
    conflicts: [
      { ruleId: 'rule-1', ruleName: 'Padaria', priority: 500, matchedCount: 2, winner: true },
      { ruleId: 'rule-2', ruleName: 'Mercado', priority: 900, matchedCount: 1, winner: false },
    ],
    sample,
  }
}

function daysUntil(from: string, dueDate: string): number {
  const start = Date.parse(`${from}T12:00:00Z`)
  const end = Date.parse(`${dueDate}T12:00:00Z`)
  return Math.round((end - start) / 86_400_000)
}

function nextInvoiceFor(db: Db) {
  const horizon = new Date(Date.parse(`${FIXTURE_TODAY}T12:00:00Z`) + 7 * 86_400_000)
    .toISOString()
    .slice(0, 10)
  const eligible = db.invoices
    .filter(
      (invoice) =>
        invoice.status !== 'PAID' && Number(invoice.outstanding) > 0 && invoice.dueDate <= horizon,
    )
    .sort((left, right) => left.dueDate.localeCompare(right.dueDate))
  const invoice = eligible[0]
  if (!invoice) return null
  const card = db.accounts.find((account) => account.id === invoice.cardAccountId)
  const cardLabel = card?.alias ?? card?.institutionName ?? 'Cartão'
  return {
    invoiceId: invoice.id,
    cardAccountId: invoice.cardAccountId,
    cardLabel,
    dueDate: invoice.dueDate,
    outstanding: invoice.outstanding,
    status: invoice.status,
    overdue: invoice.dueDate < FIXTURE_TODAY,
    daysUntilDue: daysUntil(FIXTURE_TODAY, invoice.dueDate),
  }
}

function budgetMonth(month = '2026-10') {
  const general = {
    scope: 'GENERAL',
    categoryId: null,
    categoryName: 'Mês inteiro',
    canSetLimit: true,
    limitVersion: 1,
    limitWriteToken: 'token-general',
    spent: '6420.00',
    limit: '6500.00',
    remaining: '80.00',
    percentage: '98.76923076923077',
    band: 'NEAR',
    excludedCount: 2,
  }
  const longName = 'Alimentação fora de casa e delivery'
  const exceeded = {
    scope: 'CATEGORY',
    categoryId: 'cat-alimentacao',
    categoryName: longName,
    canSetLimit: true,
    limitVersion: 1,
    limitWriteToken: 'token-food',
    spent: '880.50',
    limit: '800.00',
    remaining: '-80.50',
    percentage: '110.0625',
    band: 'EXCEEDED',
    excludedCount: 1,
  }
  const normal = {
    scope: 'CATEGORY',
    categoryId: 'cat-transporte',
    categoryName: 'Transporte',
    canSetLimit: true,
    limitVersion: 1,
    limitWriteToken: 'token-transport',
    spent: '120.00',
    limit: '500.00',
    remaining: '380.00',
    percentage: '24',
    band: 'NORMAL',
    excludedCount: 0,
  }
  const uncategorized = {
    scope: 'UNCATEGORIZED',
    categoryId: null,
    categoryName: 'Sem categoria',
    canSetLimit: false,
    limitVersion: null,
    limitWriteToken: null,
    spent: '40.00',
    limit: null,
    remaining: null,
    percentage: null,
    band: null,
    excludedCount: null,
  }
  return {
    month,
    periodStart: `${month}-01`,
    periodEnd: `${month}-28`,
    timeZone: 'America/Sao_Paulo',
    currency: 'BRL',
    general,
    categories: [exceeded, normal, uncategorized],
    quality: {
      coverage: 'PARTIAL',
      freshness: 'CURRENT',
      reason: 'COVERAGE_PARTIAL',
      sources: [
        {
          label: 'Conta Alfa',
          productType: 'TRANSACTIONS',
          importStatus: 'PARTIAL',
          coverage: 'PARTIAL',
          periodStart: '2026-10-01T03:00:00Z',
          periodEnd: '2026-10-27T03:00:00Z',
          lastImportCompletedAt: '2026-10-27T12:00:00Z',
          lastAttemptAt: '2026-10-27T13:00:00Z',
          providerUpdatedAt: '2026-10-27T11:00:00Z',
        },
      ],
    },
  }
}

function budgetEntries(url: URL) {
  if (url.searchParams.get('view') === 'EXCLUSIONS') {
    return {
      items: [
        {
          lineId: 'budget-excl-pending',
          sourceType: 'TRANSACTION',
          sourceId: 'tx-budget-pending',
          transactionId: 'tx-budget-pending',
          occurredOn: '2026-10-20',
          description: 'Compra pendente',
          origin: 'MANUAL',
          originalAmount: '-15.00',
          originalCurrency: 'BRL',
          reasonCode: 'PENDING_PURCHASE',
        },
        {
          lineId: 'budget-excl-usd',
          sourceType: 'TRANSACTION',
          sourceId: 'tx-budget-usd',
          transactionId: 'tx-budget-usd',
          occurredOn: '2026-10-21',
          description: 'Compra em dólar',
          origin: 'IMPORTED',
          originalAmount: '-10.00',
          originalCurrency: 'USD',
          reasonCode: 'FOREIGN_CURRENCY',
        },
      ],
      hasMore: false,
    }
  }
  return {
    items: [
      {
        lineId: 'budget-line-1',
        sourceType: 'TRANSACTION',
        sourceId: 'tx-aluguel',
        transactionId: 'tx-aluguel',
        occurredOn: '2026-10-06',
        description: 'Aluguel',
        origin: 'IMPORTED',
        originalAmount: '-2500.00',
        originalCurrency: 'BRL',
        contribution: '2500.00',
      },
      {
        lineId: 'budget-line-2',
        sourceType: 'TRANSACTION',
        sourceId: 'tx-food',
        transactionId: 'tx-food',
        occurredOn: '2026-10-12',
        description: 'Jantar fora',
        origin: 'MANUAL',
        originalAmount: '-880.50',
        originalCurrency: 'BRL',
        contribution: '880.50',
      },
      {
        lineId: 'budget-line-3',
        sourceType: 'TRANSACTION',
        sourceId: 'tx-refund',
        transactionId: 'tx-refund',
        occurredOn: '2026-10-18',
        description: 'Estorno restaurante',
        origin: 'MANUAL',
        originalAmount: '80.00',
        originalCurrency: 'BRL',
        contribution: '-80.00',
        purchaseId: 'tx-food',
        received: '80.00',
        appliedToMonth: '80.00',
        unappliedAmount: '0.00',
      },
    ],
    hasMore: false,
  }
}

/** Resumo do dashboard coerente com as contas/cartões do banco de teste. */
function dashboardSummary(db: Db) {
  const empty = db.accounts.length === 0
  const emptyPeriod = db.transactions.length === 0
  const pendingTransactions = db.transactions.filter(
    (transaction) => transaction.status === 'PENDING',
  )
  const pendingIncome = pendingTransactions
    .filter((transaction) => Number(transaction.amount) > 0)
    .reduce((sum, transaction) => sum + Number(transaction.amount), 0)
    .toFixed(2)
  const pendingExpenses = pendingTransactions
    .filter((transaction) => Number(transaction.amount) < 0)
    .reduce((sum, transaction) => sum + Math.abs(Number(transaction.amount)), 0)
    .toFixed(2)
  const activeBrlAccounts = db.accounts.filter(
    (account) =>
      account.status === 'ACTIVE' &&
      account.currency === 'BRL' &&
      ['BANK', 'CASH', 'WALLET'].includes(account.type),
  )
  const currentBalance = activeBrlAccounts
    .reduce((sum, account) => sum + Number(account.currentBalance), 0)
    .toFixed(2)
  const importedBalanceAccounts = activeBrlAccounts.filter(
    (account) => account.origin === 'IMPORTED',
  )
  const manualAccountCount = activeBrlAccounts.filter(
    (account) => account.origin !== 'IMPORTED',
  ).length
  const connectionCount = importedBalanceAccounts.length > 0 ? 1 : 0
  const partial = db.qualityMode === 'partial' && connectionCount > 0
  const coverageState = partial ? 'PARTIAL' : connectionCount > 0 ? 'COMPLETE' : 'NOT_APPLICABLE'

  return {
    periodStart: '2026-10-01',
    periodEnd: '2026-10-31',
    periodResult: emptyPeriod ? '0.00' : '12627.90',
    currentBalance,
    currentBalanceReferenceAt: empty
      ? null
      : db.qualityMode === 'stale'
        ? '2026-10-20T09:30:00Z'
        : '2026-10-27T09:30:00Z',
    income: emptyPeriod ? '0.00' : '16200.00',
    expenses: emptyPeriod ? '0.00' : '3572.10',
    pendingCount: pendingTransactions.length,
    pendingIncome,
    pendingExpenses,
    pendingInternalMatches: db.internalMatches.length,
    lastSuccessfulSyncAt: empty ? null : '2026-10-27T09:30:00Z',
    cardOutstandingBalance: cardOverview(db).totalOutstanding,
    investmentContributions: emptyPeriod ? '0.00' : '3000.00',
    investmentWithdrawals: emptyPeriod ? '0.00' : '500.00',
    netInvestmentContributions: emptyPeriod ? '0.00' : '2500.00',
    investmentTrackingAvailable: !empty,
    balanceQuality: {
      coverageState,
      coverageReason: partial
        ? 'COVERAGE_PARTIAL'
        : connectionCount > 0
          ? null
          : 'NO_CONNECTED_ACCOUNTS',
      connectionCount,
      completeCount: partial ? 0 : connectionCount,
      partialCount: partial ? 1 : 0,
      unknownCount: 0,
      errorCount: 0,
      actionRequiredCount: 0,
      temporaryErrorCount: 0,
      manualAccountCount,
      freshnessState: empty
        ? 'UNKNOWN'
        : db.qualityMode === 'stale'
          ? 'POSSIBLY_OUTDATED'
          : 'CURRENT',
      freshnessReason: empty
        ? 'REFERENCE_MISSING'
        : db.qualityMode === 'stale'
          ? 'REFERENCE_STALE'
          : null,
    },
    expenseQuality: {
      coverage: partial ? 'PARTIAL' : 'COMPLETE',
      freshness: 'CURRENT',
      reason: partial ? 'COVERAGE_PARTIAL' : null,
      sourceCount: connectionCount + (manualAccountCount > 0 ? 1 : 0),
    },
    nextInvoice: emptyPeriod ? null : nextInvoiceFor(db),
  }
}

function cardOverview(db: Db) {
  const items = db.cardOverviewItems
  return {
    totalOutstanding: items.reduce((sum, item) => sum + Number(item.outstanding), 0).toFixed(2),
    totalLimit: items.reduce((sum, item) => sum + Number(item.creditLimit ?? 0), 0).toFixed(2),
    totalUsed: items.reduce((sum, item) => sum + Number(item.usedAmount), 0).toFixed(2),
    nextDueDate: items.find((item) => item.nextDueDate)?.nextDueDate ?? null,
    items: items.map((item) => ({
      ...item,
      usedAmountEstimated: item.availableCreditLimit == null,
      lastSyncAt: '2026-10-27T09:30:00Z',
    })),
  }
}

function scaledMoney(value: string, factor: number): string {
  return (Number(value) * factor).toFixed(2)
}

function investmentReturns() {
  const months = ['2026-11', '2026-12'].map((month) => ({
    month,
    startDate: `${month}-01`,
    endDate: `${month}-28`,
    throughToday: month === '2026-12',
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
  }))
  return {
    from: '2026-11',
    to: '2026-12',
    assetClass: null,
    currency: 'BRL',
    preference: null,
    months,
    accumulated: { from: '2026-11', to: '2026-12', rate: '1.600000', quality: 'COMPLETE' },
  }
}

function wealthHistory(db: Db) {
  const overview = wealthOverview(db)
  return [
    {
      id: 'snap-3',
      referenceDate: '2026-10-31',
      capturedAt: '2026-11-01T03:10:00Z',
      trigger: 'SCHEDULED',
      completeness: overview.completeness,
      grossAssets: overview.grossAssets,
      liabilities: overview.liabilities,
      netWorth: overview.netWorth,
      itemCount: overview.items.length,
      includedItemCount: overview.items.filter((item) => item.included).length,
      hasPartialData: overview.completeness !== 'COMPLETE',
    },
    {
      id: 'snap-2',
      referenceDate: '2026-09-30',
      capturedAt: '2026-10-01T03:10:00Z',
      trigger: 'SCHEDULED',
      completeness: 'COMPLETE',
      grossAssets: scaledMoney(overview.grossAssets, 0.94),
      liabilities: scaledMoney(overview.liabilities, 0.9),
      netWorth: scaledMoney(overview.netWorth, 0.94),
      itemCount: overview.items.length,
      includedItemCount: overview.items.filter((item) => item.included).length,
      hasPartialData: false,
    },
    {
      id: 'snap-1',
      referenceDate: '2026-08-31',
      capturedAt: '2026-09-01T03:10:00Z',
      trigger: 'SCHEDULED',
      completeness: 'COMPLETE',
      grossAssets: scaledMoney(overview.grossAssets, 0.88),
      liabilities: scaledMoney(overview.liabilities, 0.8),
      netWorth: scaledMoney(overview.netWorth, 0.88),
      itemCount: overview.items.length,
      includedItemCount: overview.items.filter((item) => item.included).length,
      hasPartialData: false,
    },
  ]
}

function wealthSnapshotDetail(db: Db, id: string) {
  const summary = wealthHistory(db).find((snapshot) => snapshot.id === id) ?? wealthHistory(db)[0]
  const overview = wealthOverview(db)
  return {
    ...summary,
    items: overview.items.map((item) => ({
      ...item,
      currency: 'BRL',
      assetClass:
        item.sourceType === 'INVESTMENT'
          ? (db.holdings.find((holding) => holding.id === item.sourceId)?.assetClass ?? null)
          : null,
      exclusionReason: 'exclusionReason' in item ? (item.exclusionReason ?? null) : null,
      referenceDate: item.referenceDate ?? null,
    })),
  }
}

function investmentHistory(db: Db) {
  const overview = db.investmentOverview as {
    totalValue: string
    allocation: Array<{ assetClass: string; value: string; count: number; percentage: string }>
  }
  const allocation = overview.allocation
  return [
    {
      snapshotId: 'snap-1',
      referenceDate: '2026-08-31',
      totalValue: scaledMoney(overview.totalValue, 0.88),
      completeness: 'COMPLETE',
      allocation: allocation.map((entry) => ({
        ...entry,
        value: scaledMoney(entry.value, 0.88),
      })),
    },
    {
      snapshotId: 'snap-2',
      referenceDate: '2026-09-30',
      totalValue: scaledMoney(overview.totalValue, 0.94),
      completeness: 'COMPLETE',
      allocation: allocation.map((entry) => ({
        ...entry,
        value: scaledMoney(entry.value, 0.94),
      })),
    },
    {
      snapshotId: 'snap-3',
      referenceDate: '2026-10-31',
      totalValue: overview.totalValue,
      completeness: 'COMPLETE',
      allocation,
    },
  ]
}

function wealthOverview(db: Db) {
  const items = [
    ...db.wealthItems,
    ...db.wealthManualItems.map((item) => ({
      sourceType: item.kind === 'ASSET' ? 'MANUAL_ASSET' : 'MANUAL_LIABILITY',
      sourceId: item.id,
      description: item.description,
      value: item.referenceValue,
      included: true,
      origin: 'MANUAL',
      referenceDate: item.referenceDate,
      stale: false,
    })),
  ]
  const gross = items
    .filter(
      (item) =>
        item.included && item.sourceType !== 'CARD' && item.sourceType !== 'MANUAL_LIABILITY',
    )
    .reduce((sum, item) => sum + Number(item.value), 0)
  const liabilities = items
    .filter(
      (item) =>
        item.included && (item.sourceType === 'CARD' || item.sourceType === 'MANUAL_LIABILITY'),
    )
    .reduce((sum, item) => sum + Number(item.value), 0)

  return {
    referenceDate: '2026-10-27',
    grossAssets: gross.toFixed(2),
    liabilities: liabilities.toFixed(2),
    netWorth: (gross - liabilities).toFixed(2),
    completeness: 'PARTIAL',
    hasData: true,
    items,
  }
}

function investmentContribution() {
  return {
    from: '2026-09-01',
    to: '2026-11-01',
    currency: 'BRL',
    contributions: '3000.00',
    withdrawals: '500.00',
    netContributions: '2500.00',
    applied: '2800.00',
    redeemed: '0.00',
    income: '12.50',
    fees: '15.00',
    idleCash: '185.00',
    portfolioValue: '1500.00',
    cashBalance: '5432.10',
    settlementDebits: '2815.00',
    result: '600.00',
    resultPercentage: '6.67',
    cumulativeContributions: '9000.00',
    cumulativeWithdrawals: '1000.00',
    feeSource: 'DERIVED',
    reconciliationDifference: '0.00',
    contributionCount: 3,
    withdrawalCount: 1,
    applicationCount: 2,
    positionCount: 2,
    months: [
      {
        month: '2026-11',
        contributions: '1000.00',
        withdrawals: '0.00',
        netContributions: '1000.00',
        applied: '1000.00',
        redeemed: '0.00',
        income: '0.00',
        fees: '5.00',
        idleCash: '0.00',
      },
      {
        month: '2026-10',
        contributions: '1000.00',
        withdrawals: '500.00',
        netContributions: '500.00',
        applied: '1000.00',
        redeemed: '0.00',
        income: '12.50',
        fees: '5.00',
        idleCash: '185.00',
      },
      {
        month: '2026-09',
        contributions: '1000.00',
        withdrawals: '0.00',
        netContributions: '1000.00',
        applied: '800.00',
        redeemed: '0.00',
        income: '0.00',
        fees: '5.00',
        idleCash: '0.00',
      },
    ],
    flows: [
      {
        date: '2026-10-05',
        kind: 'CONTRIBUTION',
        amount: '1000.00',
        description: 'Transferência para corretora',
        accountId: 'acc-bank',
        connectionId: 'connection-1',
        transactionId: 'tx-transfer-out',
        investmentId: null,
        investmentName: null,
        investmentCode: null,
        source: 'BANK',
        status: 'CONFIRMED',
      },
      {
        date: '2026-10-08',
        kind: 'APPLICATION',
        amount: '-1000.00',
        description: 'Compra de FII Alfa',
        accountId: null,
        connectionId: 'connection-1',
        transactionId: null,
        investmentId: 'holding-1',
        investmentName: 'FII Alfa',
        investmentCode: 'AAAA11',
        source: 'PROVIDER',
        status: 'PROVIDER',
      },
      {
        date: '2026-10-20',
        kind: 'WITHDRAWAL',
        amount: '-500.00',
        description: 'Resgate para conta corrente',
        accountId: 'acc-bank',
        connectionId: 'connection-1',
        transactionId: 'tx-transfer-in',
        investmentId: null,
        investmentName: null,
        investmentCode: null,
        source: 'BANK',
        status: 'CONFIRMED',
      },
    ],
    sources: [
      {
        connectionId: 'connection-1',
        name: 'Banco Alfa',
        accountCount: 2,
        positionCount: 2,
        perimeterSource: 'ACCOUNT_FLAG',
      },
    ],
  }
}

function income(db: Db) {
  const items = [...db.incomeItems]
  const total = items.reduce((sum, item) => sum + Number(item.amount), 0)
  const byMonth: Array<{ month: string; amount: string; count: number }> = []
  const months = new Map<string, { amount: number; count: number }>()
  for (const item of items) {
    const month = item.date.slice(0, 7)
    const entry = months.get(month) ?? { amount: 0, count: 0 }
    entry.amount += Number(item.amount)
    entry.count += 1
    months.set(month, entry)
  }
  for (const [month, entry] of months) {
    byMonth.push({ month, amount: entry.amount.toFixed(2), count: entry.count })
  }
  const assets = new Map<string, { item: (typeof items)[number]; amount: number; count: number }>()
  for (const item of items) {
    const key = item.investmentId ?? item.code ?? ''
    const entry = assets.get(key) ?? { item, amount: 0, count: 0 }
    entry.amount += Number(item.amount)
    entry.count += 1
    assets.set(key, entry)
  }
  const byAsset = [...assets.values()].map(({ item, amount, count }) => ({
    investmentId: item.investmentId,
    investmentName: item.investmentName,
    code: item.code,
    amount: amount.toFixed(2),
    count,
    sharePercent: (total === 0 ? 0 : (amount / total) * 100).toFixed(1),
  }))
  const hasManual = items.some((item) => item.source === 'MANUAL')
  const hasProvider = items.some((item) => item.source === 'PROVIDER')
  return {
    from: '2025-10-27',
    to: '2026-10-27',
    total: total.toFixed(2),
    source: hasManual && hasProvider ? 'MIXED' : hasProvider ? 'PROVIDER' : 'MANUAL',
    byMonth,
    byAsset,
    items,
  }
}

/**
 * Instala o mock da API no `page` fornecido.
 *
 * O banco passado é clonado de forma rasa por chamada; cada teste recebe sua
 * própria instância para evitar vazamento de estado entre capturas.
 */
export async function installMockApi(
  page: Page,
  db: Db = seedDb(),
  options: MockApiOptions = {},
): Promise<void> {
  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  const recurring = createRecurringMock()

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    const method = request.method()

    if (matches(path, options.delayPaths)) {
      await delay(options.delayMs ?? 1_500)
    }
    if (matches(path, options.failPaths)) {
      return problem(
        route,
        503,
        'TEMPORARILY_UNAVAILABLE',
        'Não foi possível carregar os dados agora. Tente novamente em instantes.',
      )
    }

    const planned = recurring.handle(method, url, method === 'GET' ? null : request.postDataJSON())
    if (planned) return json(route, planned.status, planned.body)

    // Identidade e sessão.
    if (path === '/auth/csrf') return noContent(route)
    if (path === '/auth/me') {
      if (options.authenticated === false) {
        return problem(route, 401, 'UNAUTHENTICATED', 'Sessão não encontrada.')
      }
      return json(route, 200, db.user)
    }
    if (path === '/auth/login' && method === 'POST') return json(route, 200, db.user)
    if (path === '/auth/register' && method === 'POST') return json(route, 201, db.user)
    if (path === '/auth/logout' && method === 'POST') return noContent(route)
    if (path === '/auth/password' && method === 'PUT') return noContent(route)

    // Contas.
    if (path === '/accounts' && method === 'GET') {
      return json(route, 200, { items: db.accounts })
    }
    if (path === '/accounts' && method === 'POST') {
      return json(route, 201, { ...(db.accounts[0] ?? {}), id: 'acc-new' })
    }
    if (path.startsWith('/accounts/') && path.endsWith('/cash-summary') && method === 'GET') {
      const accountId = path.split('/')[2]
      const account = db.accounts.find((item) => item.id === accountId)
      if (!account) return notFound(route)
      const from = url.searchParams.get('from') ?? '2026-10-01'
      const to = url.searchParams.get('to') ?? '2026-10-31'
      const posted = db.transactions.filter(
        (transaction) =>
          transaction.accountId === accountId &&
          ['POSTED', 'RECONCILED'].includes(transaction.status) &&
          transaction.postedOn >= from &&
          transaction.postedOn <= to,
      )
      const amounts = posted.map((transaction) => Number(transaction.amount))
      const payments = db.invoices
        .flatMap((invoice) => invoice.payments ?? [])
        .filter(
          (payment) =>
            payment.paymentAccountId === accountId &&
            payment.status === 'CONFIRMED' &&
            payment.source === 'MANUAL' &&
            payment.paidOn >= from &&
            payment.paidOn <= to,
        )
      amounts.push(...payments.map((payment) => -Number(payment.amount)))
      const inflows = amounts.filter((value) => value >= 0).reduce((sum, value) => sum + value, 0)
      const outflows = amounts
        .filter((value) => value < 0)
        .reduce((sum, value) => sum + Math.abs(value), 0)
      return json(route, 200, {
        from,
        to,
        currency: account.currency,
        inflows: inflows.toFixed(2),
        outflows: outflows.toFixed(2),
        net: (inflows - outflows).toFixed(2),
        coverage: account.origin === 'MANUAL' ? 'COMPLETE' : 'DERIVED',
      })
    }
    if (path.startsWith('/accounts/') && path.endsWith('/reserved-balances') && method === 'GET') {
      const accountId = path.split('/')[2]
      const items = db.reservedBalances.filter((item) => item.accountId === accountId)
      return json(route, 200, { items })
    }
    if (
      path.startsWith('/accounts/') &&
      path.endsWith('/reserved-balance-treatment') &&
      method === 'PUT'
    ) {
      const accountId = path.split('/')[2]
      const account = db.accounts.find((item) => item.id === accountId)
      return account
        ? json(route, 200, {
            ...account,
            reservedBalanceTreatment: 'SEPARATE_ASSET',
            reservedBalanceTreatmentSource: 'ACCOUNT',
          })
        : notFound(route)
    }
    if (path.startsWith('/accounts/') && path.endsWith('/investment') && method === 'PUT') {
      const accountId = path.split('/')[2]
      const account = db.accounts.find((item) => item.id === accountId)
      return account ? json(route, 200, { ...account, investmentAccount: true }) : notFound(route)
    }
    if (path.startsWith('/accounts/') && method === 'GET') {
      const id = path.split('/')[2]
      const account = db.accounts.find((item) => item.id === id)
      return account ? json(route, 200, account) : notFound(route)
    }
    if (path.startsWith('/accounts/') && path.endsWith('/display-name') && method === 'PUT') {
      const id = path.split('/')[2]
      const account = db.accounts.find((item) => item.id === id)
      return account ? json(route, 200, account) : notFound(route)
    }
    if (path.startsWith('/accounts/') && path.endsWith('/display-name') && method === 'DELETE') {
      const id = path.split('/')[2]
      const account = db.accounts.find((item) => item.id === id)
      return account ? json(route, 200, account) : notFound(route)
    }
    if (path.startsWith('/accounts/') && method === 'PATCH') {
      const id = path.split('/')[2]
      const account = db.accounts.find((item) => item.id === id)
      return account ? json(route, 200, account) : notFound(route)
    }
    if (path.startsWith('/reserved-balances/') && path.endsWith('/display-name')) {
      const id = path.split('/')[2]
      const reserved = db.reservedBalances.find((item) => item.id === id)
      if (!reserved) return notFound(route)
      if (method === 'DELETE') {
        return json(route, 200, {
          ...reserved,
          name: reserved.providerName ?? reserved.name,
          nameCustomized: false,
        })
      }
      return json(route, 200, { ...reserved, name: 'Reserva de emergência', nameCustomized: true })
    }

    // Categorias.
    if (path === '/categories' && method === 'GET') {
      return json(route, 200, { items: db.categories })
    }
    if (path === '/categories' && method === 'POST') {
      return json(route, 201, { id: 'cat-new', name: 'Nova', kind: 'EXPENSE', active: true })
    }
    if (path.startsWith('/categories/') && method === 'PATCH') {
      return json(route, 200, { id: 'cat-1', name: 'Editada', kind: 'EXPENSE', active: true })
    }
    if (path.startsWith('/categories/') && method === 'DELETE') {
      return noContent(route)
    }

    // Cartões.
    if (path === '/cards/overview' && method === 'GET') {
      return json(route, 200, cardOverview(db))
    }
    if (path.startsWith('/cards/') && path.endsWith('/profile') && method === 'PUT') {
      return json(
        route,
        200,
        db.accounts.find((a) => a.id === path.split('/')[2])?.cardProfile ?? {},
      )
    }

    // Transações (com filtros por conta/categoria/estado/tipo/origem e busca).
    if (path === '/transactions/summary' && method === 'GET') {
      const categoryId = url.searchParams.get('categoryId')
      const from = url.searchParams.get('from') ?? '0000-01-01'
      const to = url.searchParams.get('to') ?? '9999-12-31'
      const counted = db.transactions.filter(
        (t) =>
          t.status !== 'PENDING' &&
          t.type !== 'TRANSFER' &&
          t.currency === 'BRL' &&
          t.postedOn >= from &&
          t.postedOn <= to &&
          (!categoryId || t.categoryId === categoryId),
      )
      const income = counted.filter((t) => Number(t.amount) > 0)
      const expenses = counted.filter((t) => Number(t.amount) < 0)
      const sum = (items: typeof counted) =>
        items.reduce((total, t) => total + Math.abs(Number(t.amount)), 0)
      return json(route, 200, {
        scope: 'PERIOD',
        from,
        to,
        income: sum(income).toFixed(2),
        expenses: sum(expenses).toFixed(2),
        result: (sum(income) - sum(expenses)).toFixed(2),
        countedCount: counted.length,
        excluded: [],
        otherCurrencies: [],
        months: [],
      })
    }
    if (path === '/transactions' && method === 'GET') {
      const accountId = url.searchParams.get('accountId')
      const categoryId = url.searchParams.get('categoryId')
      const status = url.searchParams.get('status')
      const type = url.searchParams.get('type')
      const origin = url.searchParams.get('origin')
      const q = url.searchParams.get('q')?.trim().toLowerCase()
      const uncategorized = url.searchParams.get('uncategorized') === 'true'
      const currency = url.searchParams.get('currency')
      if (q === 'erro') {
        return problem(
          route,
          503,
          'SEARCH_INDEX_UNAVAILABLE',
          'O índice de busca está indisponível.',
        )
      }
      const items = db.transactions.filter((transaction) => {
        if (accountId && transaction.accountId !== accountId) return false
        if (categoryId && transaction.categoryId !== categoryId) return false
        if (uncategorized && transaction.categoryId) return false
        if (currency && transaction.currency !== currency) return false
        if (status && transaction.status !== status) return false
        if (type && transaction.type !== type) return false
        if (origin && transaction.source !== origin) return false
        if (q && !`${transaction.description ?? ''}`.toLowerCase().includes(q)) return false
        return true
      })
      const partial = url.searchParams.get('partial') === 'true'
      return json(route, 200, {
        items,
        hasMore: false,
        total: items.length,
        coverage: q
          ? {
              status: partial ? 'PARTIAL' : 'FULL',
              indexedCount: partial ? Math.max(0, items.length - 1) : items.length,
              totalCount: partial ? items.length + 1 : items.length,
            }
          : null,
      })
    }
    if (
      path.startsWith('/transactions/') &&
      path.endsWith('/category-history') &&
      method === 'GET'
    ) {
      return json(route, 200, {
        items: [
          {
            id: 'history-1',
            changedAt: '2026-10-20T12:00:00Z',
            origin: 'USER_OVERRIDE',
            oldCategoryId: 'cat-feira',
            oldCategoryName: 'Feira',
            newCategoryId: 'cat-moradia',
            newCategoryName: 'Moradia',
            categorySourceBefore: 'PROVIDER',
            categorySourceAfter: 'USER_OVERRIDE',
            reason: 'Correção pontual',
          },
        ],
        hasMore: false,
      })
    }
    if (path.startsWith('/transactions/') && method === 'GET') {
      const id = path.split('/')[2]
      const transaction = db.transactions.find((item) => item.id === id)
      return transaction ? json(route, 200, transaction) : notFound(route)
    }
    if (path === '/transactions' && method === 'POST') {
      return json(route, 201, { id: 'tx-new', accountId: 'acc-cash', source: 'MANUAL' })
    }
    if (path.startsWith('/transactions/') && method === 'PATCH') {
      const id = path.split('/')[2]
      const transaction = db.transactions.find((item) => item.id === id)
      return transaction ? json(route, 200, transaction) : notFound(route)
    }
    if (path.startsWith('/transactions/') && method === 'DELETE') {
      return noContent(route)
    }
    if (path === '/transactions/category-batches/preview') {
      return json(route, 200, screenshotBatch(db))
    }
    if (path.startsWith('/transactions/category-batches/') && path.endsWith('/items')) {
      const batch = screenshotBatch(db)
      return json(route, 200, { items: batch.sample, hasMore: false })
    }
    if (path.startsWith('/transactions/category-batches/') && path.endsWith('/apply')) {
      return json(route, 200, { ...screenshotBatch(db), status: 'APPLIED', appliedCount: 2 })
    }
    if (path.startsWith('/transactions/category-batches/') && path.endsWith('/undo')) {
      return json(route, 200, { ...screenshotBatch(db), status: 'REVERTED', appliedCount: 2 })
    }
    if (path === '/categorization-rules' && method === 'GET') {
      return json(route, 200, [
        {
          id: 'rule-1',
          name: 'Padaria',
          matcherKind: 'MERCHANT',
          matcherValue: 'padaria',
          categoryId: 'cat-alimentacao',
          categoryName: 'Alimentação',
          priority: 500,
          definitionVersion: 1,
          active: true,
        },
      ])
    }
    if (path === '/categorization-rules' && method === 'POST') {
      return json(route, 201, {
        id: 'rule-new',
        name: 'Nova regra',
        categoryId: 'cat-alimentacao',
        categoryName: 'Alimentação',
        priority: 500,
        definitionVersion: 1,
        active: true,
      })
    }
    if (path.startsWith('/categorization-rules/') && method === 'PATCH') {
      return json(route, 200, {
        id: 'rule-1',
        name: 'Padaria',
        categoryId: 'cat-alimentacao',
        categoryName: 'Alimentação',
        priority: 700,
        definitionVersion: 1,
        active: false,
      })
    }
    if (path.endsWith('/preview') && path.startsWith('/categorization-rules/')) {
      return json(route, 200, { ...screenshotBatch(db), mode: 'RULE', ruleId: 'rule-1' })
    }
    if (path.endsWith('/revert') && path.startsWith('/categorization-rules/')) {
      return json(route, 200, { reverted: 1 })
    }

    // Reconciliação (movimentos internos).
    if (path.startsWith('/internal-matches') && method === 'GET') {
      return json(route, 200, { items: db.internalMatches, hasMore: false })
    }
    if (path.endsWith('/confirm') && method === 'POST') {
      return json(route, 200, { ...(db.internalMatches[0] ?? {}), status: 'CONFIRMED' })
    }
    if (path.endsWith('/reject') && method === 'POST') {
      return json(route, 200, { ...(db.internalMatches[0] ?? {}), status: 'REJECTED' })
    }

    // Faturas: consulta mensal por vencimento (F12).
    if (path.startsWith('/cards/') && path.includes('/invoices/by-month/') && method === 'GET') {
      const parts = path.split('/')
      const accountId = parts[2] ?? ''
      const month = parts[5] ?? ''
      const invoiceId = new URL(route.request().url()).searchParams.get('invoiceId')
      const cardInvoices = db.invoices.filter(
        (invoice) => invoice.cardAccountId === accountId && invoice.dueDate,
      )
      const sameMonth = cardInvoices
        .filter((invoice) => invoice.dueDate.slice(0, 7) === month)
        .sort(
          (left, right) =>
            left.dueDate.localeCompare(right.dueDate) ||
            left.cycleStart.localeCompare(right.cycleStart) ||
            left.id.localeCompare(right.id),
        )
      if (sameMonth.length === 0) {
        let nearest: (typeof cardInvoices)[number] | undefined
        let best = Number.POSITIVE_INFINITY
        for (const candidate of cardInvoices) {
          const [year = 0, number = 0] = candidate.dueDate.slice(0, 7).split('-').map(Number)
          const [targetYear = 0, targetNumber = 0] = month.split('-').map(Number)
          const distance = Math.abs((year - targetYear) * 12 + (number - targetNumber))
          const previous = `${year}-${number}` < month
          if (
            distance < best ||
            (distance === best &&
              previous &&
              nearest !== undefined &&
              !(nearest.dueDate.slice(0, 7) < month))
          ) {
            best = distance
            nearest = candidate
          }
        }
        return route.fulfill({
          status: 404,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            type: 'urn:delta-finance:error:invoice_month_not_found',
            title: 'Not Found',
            status: 404,
            code: 'INVOICE_MONTH_NOT_FOUND',
            detail: 'Sem fatura neste mês.',
            ...(nearest
              ? {
                  nearestInvoice: {
                    id: nearest.id,
                    dueDate: nearest.dueDate,
                    cycleStart: nearest.cycleStart,
                  },
                }
              : {}),
          }),
        })
      }
      const selected = invoiceId ? sameMonth.find((item) => item.id === invoiceId) : sameMonth[0]
      if (!selected) return notFound(route)
      const items = selected.items ?? []
      const purchasesTotal = items
        .filter((item) => item.kind === 'PURCHASE' || item.kind === 'INSTALLMENT')
        .reduce((total, item) => total + Number(item.amount), 0)
        .toFixed(2)
      return json(route, 200, {
        ...selected,
        items,
        payments: selected.payments ?? [],
        paymentPairs: selected.paymentPairs ?? [],
        sameMonthInvoices: sameMonth.map((invoice) => ({
          id: invoice.id,
          dueDate: invoice.dueDate,
          cycleStart: invoice.cycleStart,
        })),
        purchasesTotal: (selected as { officialOnly?: boolean }).officialOnly
          ? null
          : purchasesTotal,
      })
    }
    // Faturas.
    if (path.startsWith('/cards/') && path.endsWith('/invoices') && method === 'GET') {
      const accountId = path.split('/')[2]
      const items = db.invoices.filter((invoice) => invoice.cardAccountId === accountId)
      return json(route, 200, { items, hasMore: false })
    }
    if (path.startsWith('/invoices/') && method === 'GET') {
      const id = path.split('/')[2]
      const invoice = db.invoices.find((item) => item.id === id)
      return invoice ? json(route, 200, invoice) : notFound(route)
    }
    if (path.startsWith('/invoices/') && path.endsWith('/items') && method === 'POST') {
      return json(route, 201, {
        id: 'item-new',
        invoiceId: 'inv-open',
        kind: 'MANUAL_ADJUSTMENT',
        reportingEffect: 'EXPENSE_INCREASE',
        source: 'MANUAL',
        description: 'Ajuste',
        amount: '10.00',
        occurredOn: '2026-10-27',
      })
    }
    if (path.startsWith('/invoice-items/') && method === 'PATCH') {
      return json(route, 200, {})
    }
    if (path.startsWith('/invoice-items/') && method === 'DELETE') {
      return noContent(route)
    }
    if (path.startsWith('/invoice-items/') && path.endsWith('/corrections') && method === 'GET') {
      return json(route, 200, [
        {
          id: 'corr-1',
          invoiceItemId: 'item-open-3',
          fieldName: 'amount',
          oldValue: '35.10',
          newValue: '30.10',
          reason: 'Ajuste de juros',
          changedAt: '2026-10-22T12:00:00Z',
        },
      ])
    }
    if (path.startsWith('/invoices/') && path.endsWith('/payments') && method === 'POST') {
      const id = path.split('/')[2]
      const body = JSON.parse(request.postData() ?? '{}') as {
        amount?: string
        paymentAccountId?: string
        paidOn?: string
      }
      const invoice = db.invoices.find((item) => item.id === id)
      const amount = body.amount ?? '100.00'
      const payment = {
        id: 'pay-new',
        invoiceId: id ?? 'inv-open',
        paymentAccountId: body.paymentAccountId ?? 'acc-bank',
        amount,
        paidOn: body.paidOn ?? '2026-10-27',
        status: 'CONFIRMED' as const,
        source: 'MANUAL' as const,
      }
      if (invoice) {
        const paymentsTotal = (Number(invoice.paymentsTotal) + Number(amount)).toFixed(2)
        const outstanding = Math.max(0, Number(invoice.outstanding) - Number(amount)).toFixed(2)
        invoice.paymentsTotal = paymentsTotal
        invoice.outstanding = outstanding
        invoice.payments = [...(invoice.payments ?? []), payment]
        const overview = db.cardOverviewItems.find(
          (item) => item.accountId === invoice.cardAccountId,
        )
        if (overview) {
          overview.outstanding = Math.max(0, Number(overview.outstanding) - Number(amount)).toFixed(
            2,
          )
        }
      }
      return json(route, 201, payment)
    }
    if (
      path.startsWith('/invoices/') &&
      path.endsWith('/payment-pairs/decision') &&
      method === 'POST'
    ) {
      const id = path.split('/')[2]
      const invoice = db.invoices.find((item) => item.id === id)
      if (!invoice) return notFound(route)
      const body = JSON.parse(request.postData() ?? '{}') as { decision?: string }
      const same = body.decision === 'SAME_PAYMENT'
      return json(route, 200, {
        ...invoice,
        paymentsTotal: same ? '100.00' : '200.00',
        outstanding: same ? '200.00' : '100.00',
      })
    }
    if (
      path.startsWith('/invoices/') &&
      path.endsWith('/reconcile-provider') &&
      method === 'POST'
    ) {
      return json(route, 200, db.invoices[0])
    }

    // Integração e conexões.
    if (path === '/integrations/pluggy' && method === 'GET') {
      return json(route, 200, db.integration)
    }
    if (path === '/integrations/pluggy' && method === 'PUT') {
      return json(route, 200, db.integration)
    }
    if (path === '/integrations/pluggy/validate' && method === 'POST') {
      return json(route, 200, {
        valid: true,
        message: 'Credenciais válidas.',
        itemValidated: false,
      })
    }
    if (path === '/integrations/pluggy' && method === 'DELETE') {
      return noContent(route)
    }
    if (path === '/connections' && method === 'GET') {
      return json(route, 200, { items: db.connections, hasMore: false })
    }
    if (path === '/connections' && method === 'POST') {
      return json(route, 201, {
        id: 'connection-2',
        itemIdMasked: 'item…-002',
        institutionName: 'Banco Beta',
        displayName: 'Banco Beta',
        nameCustomized: false,
        status: 'ACTIVE',
        consentExpiresAt: '2027-10-22T12:00:00Z',
        accountCount: 0,
        quality: {
          state: 'IMPORT_PENDING',
          reasonCode: 'IMPORT_PENDING',
          action: 'WAIT_IMPORT',
          actionRequired: false,
          providerLastUpdatedAt: null,
          metadataCheckedAt: '2026-10-27T09:30:00Z',
          lastImportCompletedAt: null,
          lastImportCompletedStatus: null,
          nextAutoSyncAt: null,
          coverageState: 'UNKNOWN',
        },
      })
    }
    if (path.startsWith('/connections/') && path.endsWith('/quality') && method === 'GET') {
      const id = path.split('/')[2]
      const connection = db.connections.find((item) => item.id === id) ?? db.connections[0]
      return json(route, 200, {
        summary: connection?.quality ?? {
          state: 'UNKNOWN',
          reasonCode: 'COVERAGE_UNKNOWN',
          action: 'CHECK_AVAILABLE_DATA',
          actionRequired: false,
          coverageState: 'UNKNOWN',
        },
        products: [
          {
            product: 'ACCOUNTS',
            originAvailability: 'AVAILABLE',
            importStatus: 'IMPORTED',
            resourceCount: 2,
            availableResourceCount: 2,
            pendingResourceCount: 0,
            unavailableResourceCount: 0,
            action: 'NONE',
          },
          {
            product: 'CREDIT_CARDS',
            originAvailability: 'AVAILABLE',
            importStatus: 'IMPORTED',
            resourceCount: 1,
            availableResourceCount: 1,
            pendingResourceCount: 0,
            unavailableResourceCount: 0,
            action: 'NONE',
          },
        ],
      })
    }
    if (path.startsWith('/connections/') && path.endsWith('/sync') && method === 'POST') {
      return json(route, 202, { jobId: 'job-1', status: 'QUEUED' })
    }
    if (
      path.startsWith('/connections/') &&
      path.endsWith('/reserved-balance-treatment') &&
      method === 'PUT'
    ) {
      const id = path.split('/')[2]
      const connection = db.connections.find((item) => item.id === id)
      return connection
        ? json(route, 200, { ...connection, reservedBalanceTreatment: 'SEPARATE_ASSET' })
        : notFound(route)
    }
    if (path.startsWith('/connections/') && method === 'DELETE') {
      return noContent(route)
    }

    // Sincronização.
    if (path === '/sync/status' && method === 'GET') {
      return json(route, 200, {
        integrations: [db.integration],
        connections: db.connections,
        pendingJobs: 1,
        pendingInternalMatches: db.internalMatches.length,
      })
    }
    if (path === '/sync/runs' && method === 'GET') {
      return json(route, 200, { items: db.syncRuns, hasMore: false })
    }

    // Investimentos.
    if (path === '/investments/history') {
      return json(route, 200, investmentHistory(db))
    }
    if (path === '/investments/contributions') {
      return json(route, 200, investmentContribution())
    }
    if (path === '/investments/returns' && method === 'GET') {
      return json(route, 200, investmentReturns())
    }
    if (path === '/investments/perimeter-suggestions') {
      return json(route, 200, { items: [] })
    }
    if (path === '/investments/overview') {
      return json(route, 200, db.investmentOverview)
    }
    if (path === '/investments/holdings' && method === 'GET') {
      const status = url.searchParams.get('status')
      const assetClass = url.searchParams.get('assetClass')
      const items = db.holdings.filter((holding) => {
        if (assetClass && holding.assetClass !== assetClass) return false
        if (!status || status === 'ALL') return true
        if (status === 'ACTIVE') return holding.status !== 'CLOSED'
        if (status === 'CLOSED') return holding.status === 'CLOSED'
        return holding.status === status
      })
      return json(route, 200, { items })
    }
    if (path.startsWith('/investments/holdings/') && method === 'GET') {
      const id = path.split('/')[3]
      const holding = db.holdings.find((item) => item.id === id)
      return holding ? json(route, 200, holding) : notFound(route)
    }
    if (path === '/investments/sources') {
      return json(route, 200, { items: (db.investmentOverview.coverage as unknown[]) ?? [] })
    }
    if (path === '/investments/income' && method === 'GET') {
      return json(route, 200, income(db))
    }
    if (path === '/investments/income' && method === 'POST') {
      return json(route, 201, {
        id: 'income-new',
        targetId: 'holding-1',
        incomeType: 'DIVIDEND',
        incomeDate: '2026-10-27',
        amount: '7.50',
        source: 'MANUAL',
        createdAt: '2026-10-27T12:00:00Z',
      })
    }
    if (path.startsWith('/investments/income/') && method === 'DELETE') {
      return noContent(route)
    }
    if (path.endsWith('/cost-basis') && method === 'PATCH') {
      return noContent(route)
    }
    if (path.endsWith('/asset-class') && method === 'PATCH') {
      return noContent(route)
    }

    // Patrimônio.
    if (path.startsWith('/wealth/reserved-balances/') && path.endsWith('/history')) {
      return json(route, 200, { items: db.reservedBalanceHistory })
    }
    if (path === '/wealth/history' && method === 'GET') {
      return json(route, 200, wealthHistory(db))
    }
    if (path.startsWith('/wealth/history/') && method === 'GET') {
      return json(route, 200, wealthSnapshotDetail(db, path.split('/').pop() ?? 'snap-3'))
    }
    if (path === '/wealth/history' && method === 'POST') {
      return json(route, 201, wealthSnapshotDetail(db, 'snap-3'))
    }
    if (path === '/wealth/overview') {
      return json(route, 200, wealthOverview(db))
    }
    if (path === '/wealth/manual-items' && method === 'GET') {
      return json(route, 200, { items: db.wealthManualItems })
    }
    if (path === '/wealth/manual-items' && method === 'POST') {
      return json(route, 201, { id: 'item-new', kind: 'ASSET', type: 'IMOVEL' })
    }
    if (path.startsWith('/wealth/manual-items/') && method === 'DELETE') {
      return noContent(route)
    }
    if (path.startsWith('/wealth/manual-items/') && method === 'PATCH') {
      return json(route, 200, { id: 'item-1' })
    }

    // Metas.
    if (path === '/goals' && method === 'GET') {
      return json(route, 200, { items: db.goals })
    }
    if (path.startsWith('/goals/') && path.endsWith('/progress') && method === 'GET') {
      const id = path.split('/')[2]
      const goal = db.goals.find((item) => item.id === id)
      return goal
        ? json(route, 200, {
            basis: goal.sourceType === 'MANUAL' ? 'MANUAL' : 'WEALTH_SNAPSHOT',
            items: goal.progressHistory,
          })
        : notFound(route)
    }
    if (/^\/goals\/[^/]+$/.test(path) && method === 'GET') {
      const id = path.split('/')[2]
      const goal = db.goals.find((item) => item.id === id)
      return goal ? json(route, 200, goal) : notFound(route)
    }
    if (path === '/goals' && method === 'POST') {
      return json(route, 201, db.goals[0])
    }
    if (path.startsWith('/goals/') && path.endsWith('/migration-notice/acknowledgement')) {
      return noContent(route)
    }
    if (path.startsWith('/goals/') && path.endsWith('/status') && method === 'POST') {
      return json(route, 200, db.goals[0])
    }
    if (path.startsWith('/goals/') && method === 'PATCH') {
      return json(route, 200, db.goals[0])
    }
    if (path.startsWith('/goals/') && method === 'DELETE') {
      return noContent(route)
    }

    // Orçamento mensal.
    if (/^\/budgets\/months\/\d{4}-\d{2}$/.test(path)) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Spending-Revision': 'rev-budget-2026-10' },
        body: JSON.stringify(budgetMonth(path.split('/')[3])),
      })
    }
    if (/^\/budgets\/months\/\d{4}-\d{2}\/limits$/.test(path)) {
      const data = budgetMonth(path.split('/')[3])
      return json(route, 200, {
        month: data.month,
        currency: data.currency,
        items: [data.general, ...data.categories.filter((item) => item.limit)],
      })
    }
    if (/^\/budgets\/months\/\d{4}-\d{2}\/entries$/.test(path)) {
      return json(route, 200, budgetEntries(url))
    }

    // Dashboard e relatórios.
    if (path === '/dashboard/summary') {
      return json(route, 200, dashboardSummary(db))
    }
    if (path === '/dashboard/categories') {
      if (db.transactions.length === 0) {
        return json(route, 200, [])
      }
      if (url.searchParams.get('direction') === 'INCOME') {
        return json(route, 200, [
          {
            categoryId: 'cat-salario',
            categoryName: 'Salário',
            amount: '15000.00',
            transactionCount: 1,
          },
          {
            categoryId: 'cat-rendimentos',
            categoryName: 'Rendimentos',
            amount: '1000.00',
            transactionCount: 1,
          },
          {
            categoryId: 'cat-outros-receita',
            categoryName: 'Outros',
            amount: '200.00',
            transactionCount: 1,
          },
        ])
      }
      return json(route, 200, [
        {
          categoryId: 'cat-moradia',
          categoryName: 'Moradia',
          amount: '2500.00',
          transactionCount: 1,
        },
        {
          categoryId: 'cat-alimentacao',
          categoryName: 'Alimentação',
          amount: '540.00',
          transactionCount: 1,
        },
        { categoryId: 'cat-saude', categoryName: 'Saúde', amount: '300.00', transactionCount: 1 },
        { categoryId: 'cat-feira', categoryName: 'Feira', amount: '232.10', transactionCount: 1 },
      ])
    }
    if (path === '/dashboard/timeseries') {
      if (db.transactions.length === 0) {
        return json(route, 200, [])
      }
      if (url.searchParams.get('bucket') === 'MONTH') {
        return json(route, 200, [
          {
            label: 'mai/2026',
            start: '2026-05-01',
            end: '2026-06-01',
            income: '0.00',
            expenses: '0.00',
            result: '0.00',
            expenseCoverage: 'COMPLETE',
          },
          {
            label: 'jun/2026',
            start: '2026-06-01',
            end: '2026-07-01',
            income: '15000.00',
            expenses: '3200.00',
            result: '11800.00',
            expenseCoverage: 'COMPLETE',
          },
          {
            label: 'jul/2026',
            start: '2026-07-01',
            end: '2026-08-01',
            income: '15000.00',
            expenses: '4100.00',
            result: '10900.00',
            expenseCoverage: 'COMPLETE',
          },
          {
            label: 'ago/2026',
            start: '2026-08-01',
            end: '2026-09-01',
            income: '15000.00',
            expenses: '3800.00',
            result: '11200.00',
            expenseCoverage: 'COMPLETE',
          },
          {
            label: 'set/2026',
            start: '2026-09-01',
            end: '2026-10-01',
            income: '15000.00',
            expenses: '2900.00',
            result: '12100.00',
            expenseCoverage: 'COMPLETE',
          },
          {
            label: 'out/2026',
            start: '2026-10-01',
            end: '2026-11-01',
            income: '16200.00',
            expenses: '3572.10',
            result: '12627.90',
            expenseCoverage: 'COMPLETE',
          },
        ])
      }
      return json(route, 200, [
        {
          label: '06/10',
          start: '2026-10-06',
          end: '2026-10-12',
          income: '15200.00',
          expenses: '2500.00',
          result: '12700.00',
        },
        {
          label: '13/10',
          start: '2026-10-13',
          end: '2026-10-19',
          income: '1000.00',
          expenses: '532.10',
          result: '467.90',
        },
        {
          label: '20/10',
          start: '2026-10-20',
          end: '2026-10-26',
          income: '0.00',
          expenses: '540.00',
          result: '-540.00',
        },
      ])
    }
    if (path === '/reports/entries') {
      if (db.transactions.length === 0) {
        return json(route, 200, { items: [], hasMore: false })
      }
      const categoryId = url.searchParams.get('categoryId')
      const accountId = url.searchParams.get('accountId')
      const type = url.searchParams.get('type')
      const origin = url.searchParams.get('origin')
      const entries = [
        {
          id: 'entry-1',
          source: 'TRANSACTION',
          sourceId: 'tx-aluguel',
          origin: 'IMPORTED',
          occurredOn: '2026-10-06',
          amount: '-2500.00',
          description: 'Aluguel',
          categoryId: 'cat-moradia',
          accountId: 'acc-bank',
          type: 'DEBIT',
        },
        {
          id: 'entry-2',
          source: 'TRANSACTION',
          sourceId: 'tx-feira',
          origin: 'MANUAL',
          occurredOn: '2026-10-12',
          amount: '-232.10',
          description: 'Feira da semana',
          categoryId: 'cat-feira',
          accountId: 'acc-cash',
          type: 'DEBIT',
        },
        {
          id: 'entry-3',
          source: 'TRANSACTION',
          sourceId: 'tx-mercado',
          origin: 'IMPORTED',
          occurredOn: '2026-10-18',
          amount: '-540.00',
          description: 'Mercado do mês',
          categoryId: 'cat-alimentacao',
          accountId: 'acc-bank',
          type: 'DEBIT',
        },
        {
          id: 'entry-4',
          source: 'TRANSACTION',
          sourceId: 'tx-farmacia',
          origin: 'IMPORTED',
          occurredOn: '2026-10-22',
          amount: '-300.00',
          description: 'Farmácia',
          categoryId: 'cat-saude',
          accountId: 'acc-bank',
          type: 'DEBIT',
        },
      ].filter(
        (entry) =>
          (!categoryId || entry.categoryId === categoryId) &&
          (!accountId || entry.accountId === accountId) &&
          (!type || entry.type === type) &&
          (!origin || entry.origin === origin),
      )
      return json(route, 200, { items: entries, hasMore: false })
    }

    // Privacidade.
    if (path === '/me/export') {
      return route.fulfill({
        status: 200,
        contentType: 'application/zip',
        body: Buffer.from('PK\u0003\u0004delta-finance-export'),
      })
    }
    if (path === '/me/delete' && method === 'POST') {
      return route.fulfill({ status: 202 })
    }

    return notFound(route)
  })
}
