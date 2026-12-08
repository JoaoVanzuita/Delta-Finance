import { vi } from 'vitest'

import type {
  InvestmentContribution,
  InvestmentHolding,
  InvestmentIncome,
  InvestmentIncomeItem,
  InvestmentOverview,
  InvestmentPerimeterSuggestionList,
  InvestmentPreference,
  InvestmentReturnSeries,
} from '@/lib/api/finance'

export const USER = {
  id: 'user-1',
  username: 'alice.invest',
  createdAt: '2026-10-20T12:00:00Z',
}

const TODAY = '2026-10-27'

export const HOLDINGS: InvestmentHolding[] = [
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
    name: 'CDB Alfa',
    code: 'CDB-1',
    isin: null,
    type: 'FIXED_INCOME',
    subtype: 'CDB',
    assetClass: 'RENDA_FIXA',
    classificationSource: 'PROVIDER',
    status: 'ACTIVE',
    currency: 'BRL',
    quantity: '1',
    unitValue: '250.00',
    amount: '250.00',
    balance: '250.00',
    amountOriginal: null,
    amountProfit: null,
    amountWithdrawal: '250.00',
    taxes: null,
    taxes2: null,
    rate: '100',
    rateType: 'CDI',
    fixedAnnualRate: '2.00',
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
  {
    id: 'holding-4',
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

export const OVERVIEW: InvestmentOverview = {
  referenceDate: TODAY,
  providerValue: '1750.00',
  totalValue: '1750.00',
  activeCount: 3,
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
  allocation: [
    { assetClass: 'FII', value: '1500.00', count: 2, percentage: '85.71' },
    { assetClass: 'RENDA_FIXA', value: '250.00', count: 1, percentage: '14.29' },
  ],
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

export const INCOME: InvestmentIncome = {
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
      transactionId: null,
      possibleDuplicate: null,
    },
  ],
}

const LONG_NAME = 'Fundo de Investimento Imobiliário Logística Exemplo Sintético'

function incomeItem(
  overrides: Partial<InvestmentIncomeItem> & Pick<InvestmentIncomeItem, 'date' | 'amount'>,
): InvestmentIncomeItem {
  return {
    id: null,
    investmentId: null,
    investmentName: null,
    code: null,
    type: null,
    incomeType: 'RENT',
    description: null,
    source: 'BANK',
    editable: false,
    transactionId: null,
    possibleDuplicate: null,
    ...overrides,
  }
}

const ALFA = { investmentId: 'holding-1', investmentName: 'FII Alfa', code: 'AAAA11' }
const BETA = { investmentId: 'holding-2', investmentName: 'FII Beta', code: 'BBBB11' }
const LONG = { investmentId: 'holding-long', investmentName: LONG_NAME, code: 'LOGS11' }

/** Aba Proventos preenchida com as três origens. Dados sintéticos. */
export const FILLED_INCOME: InvestmentIncome = {
  from: '2025-10-27',
  to: TODAY,
  total: '160.60',
  source: 'MIXED',
  byMonth: [
    { month: '2026-09', amount: '50.00', count: 2 },
    { month: '2026-10', amount: '110.60', count: 5 },
  ],
  byAsset: [
    { ...BETA, amount: '88.10', count: 2, sharePercent: '54.9' },
    { ...ALFA, amount: '52.50', count: 2, sharePercent: '32.7' },
    { ...LONG, amount: '10.00', count: 1, sharePercent: '6.2' },
    {
      investmentId: null,
      investmentName: null,
      code: 'ZZZZ11',
      amount: '7.00',
      count: 1,
      sharePercent: '4.4',
    },
    {
      investmentId: null,
      investmentName: null,
      code: null,
      amount: '3.00',
      count: 1,
      sharePercent: '1.9',
    },
  ],
  items: [
    incomeItem({
      ...ALFA,
      date: '2026-10-26',
      amount: '12.50',
      incomeType: 'INTEREST',
      source: 'PROVIDER',
    }),
    incomeItem({
      ...BETA,
      id: 'manual-duplicado',
      date: '2026-10-18',
      amount: '45.00',
      source: 'MANUAL',
      editable: true,
      possibleDuplicate: { transactionId: 'tx-beta', date: '2026-10-16', amount: '43.10' },
    }),
    incomeItem({ ...BETA, date: '2026-10-16', amount: '43.10', transactionId: 'tx-beta' }),
    incomeItem({
      date: '2026-10-05',
      amount: '7.00',
      code: 'ZZZZ11',
      transactionId: 'tx-sem-posicao',
    }),
    incomeItem({ date: '2026-10-05', amount: '3.00', transactionId: 'tx-sem-codigo' }),
    incomeItem({ ...ALFA, date: '2026-09-15', amount: '40.00', transactionId: 'tx-alfa' }),
    incomeItem({
      ...LONG,
      id: 'manual-simples',
      date: '2026-09-10',
      amount: '10.00',
      source: 'MANUAL',
      editable: true,
    }),
  ],
}

export const FILLED_OVERVIEW: InvestmentOverview = {
  ...OVERVIEW,
  incomeLast12Months: '160.60',
  incomeSource: 'MIXED',
}

interface StubOptions {
  readonly holdings?: InvestmentHolding[]
  readonly overview?: InvestmentOverview
  readonly income?: InvestmentIncome
  readonly contributions?: InvestmentContribution
  readonly returns?: InvestmentReturnSeries
  readonly preference?: InvestmentPreference | null
  readonly suggestions?: InvestmentPerimeterSuggestionList
}

/** Meses completo, parcial e indisponível, com referência inicialmente ausente. */
export const RETURN_SERIES: InvestmentReturnSeries = {
  from: '2026-08',
  to: '2026-11',
  assetClass: null,
  currency: 'BRL',
  preference: null,
  months: [
    {
      month: '2026-08',
      startDate: null,
      endDate: '2026-08-31',
      throughToday: false,
      startValue: null,
      endValue: '50000.00',
      netApplied: '0.00',
      income: '0.00',
      appreciation: null,
      gain: null,
      rate: null,
      reference: null,
      differencePp: null,
      quality: 'UNAVAILABLE',
      reasons: ['NO_OPENING_VALUE'],
    },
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
      endDate: '2026-10-31',
      throughToday: false,
      startValue: '50400.00',
      endValue: '50400.00',
      netApplied: '0.00',
      income: '0.00',
      appreciation: '0.00',
      gain: '0.00',
      rate: '0.000000',
      reference: null,
      differencePp: null,
      quality: 'PARTIAL',
      reasons: ['FOREIGN_CURRENCY'],
    },
    {
      month: '2026-11',
      startDate: '2026-10-31',
      endDate: '2026-11-30',
      throughToday: false,
      startValue: '50000.00',
      endValue: '50000.00',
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
  ],
  accumulated: { from: '2026-09', to: '2026-11', rate: '1.606400', quality: 'PARTIAL' },
}

export const PERIMETER_SUGGESTIONS: InvestmentPerimeterSuggestionList = {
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
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

export const INVESTMENT_HISTORY = [
  {
    snapshotId: 'snap-inv-2',
    referenceDate: '2026-10-31',
    totalValue: '1750.00',
    completeness: 'COMPLETE',
    allocation: [
      { assetClass: 'FII', value: '1500.00', percentage: '85.71', positionCount: 2 },
      { assetClass: 'RENDA_FIXA', value: '250.00', percentage: '14.29', positionCount: 1 },
    ],
  },
  {
    snapshotId: 'snap-inv-1',
    referenceDate: '2026-09-30',
    totalValue: '1600.00',
    completeness: 'COMPLETE',
    allocation: [
      { assetClass: 'FII', value: '1400.00', percentage: '87.50', positionCount: 2 },
      { assetClass: 'RENDA_FIXA', value: '200.00', percentage: '12.50', positionCount: 1 },
    ],
  },
]

const SNAPSHOT_DETAIL = {
  id: 'snap-inv-2',
  referenceDate: '2026-10-31',
  capturedAt: '2026-11-01T03:10:00Z',
  trigger: 'SCHEDULED',
  completeness: 'COMPLETE',
  grossAssets: '1750.00',
  liabilities: '0.00',
  netWorth: '1750.00',
  itemCount: 3,
  includedItemCount: 3,
  hasPartialData: false,
  items: [
    {
      sourceType: 'INVESTMENT',
      sourceId: 'holding-1',
      description: 'FII Alfa (AAAA11)',
      value: '1000.00',
      currency: 'BRL',
      assetClass: 'FII',
      included: true,
      exclusionReason: null,
      referenceDate: '2026-10-31',
      stale: false,
    },
    {
      sourceType: 'INVESTMENT',
      sourceId: 'holding-2',
      description: 'FII Beta (BBBB11)',
      value: '500.00',
      currency: 'BRL',
      assetClass: 'FII',
      included: true,
      exclusionReason: null,
      referenceDate: '2026-10-31',
      stale: false,
    },
    {
      sourceType: 'INVESTMENT',
      sourceId: 'holding-3',
      description: 'CDB Alfa (CDB-1)',
      value: '250.00',
      currency: 'BRL',
      assetClass: 'RENDA_FIXA',
      included: true,
      exclusionReason: null,
      referenceDate: '2026-10-31',
      stale: false,
    },
  ],
}

export const CONTRIBUTIONS: InvestmentContribution = {
  from: '2026-10-01',
  to: '2026-10-31',
  currency: 'BRL',
  contributions: '53474.02',
  withdrawals: '0.00',
  netContributions: '53474.02',
  applied: '53427.70',
  redeemed: '0.00',
  income: '0.00',
  fees: '45.47',
  idleCash: '0.85',
  portfolioValue: '51197.54',
  cashBalance: '0.85',
  settlementDebits: '53473.17',
  result: '-2275.63',
  resultPercentage: '-4.26',
  cumulativeContributions: '53474.02',
  cumulativeWithdrawals: '0.00',
  feeSource: 'DERIVED',
  trackingAvailable: true,
  reconciliationDifference: '0.00',
  contributionCount: 4,
  withdrawalCount: 0,
  applicationCount: 28,
  positionCount: 12,
  months: [
    {
      month: '2026-10',
      contributions: '53474.02',
      withdrawals: '0.00',
      netContributions: '53474.02',
      applied: '53427.70',
      redeemed: '0.00',
      income: '0.00',
      fees: '45.47',
      idleCash: '0.85',
    },
  ],
  flows: [
    {
      date: '2026-10-26',
      kind: 'CONTRIBUTION',
      amount: '25000.00',
      description: 'TED recebida para investimento',
      accountId: 'account-1',
      connectionId: 'connection-1',
      transactionId: 'tx-1',
      investmentId: null,
      investmentName: null,
      investmentCode: null,
      source: 'BANK',
      status: 'CONFIRMED',
    },
    {
      date: '2026-10-26',
      kind: 'APPLICATION',
      amount: '-1985.98',
      description: 'Aplicação',
      accountId: null,
      connectionId: 'connection-1',
      transactionId: null,
      investmentId: 'holding-1',
      investmentName: 'FII Alfa',
      investmentCode: 'AAAA11',
      source: 'PROVIDER',
      status: 'PROVIDER',
    },
  ],
  sources: [
    {
      connectionId: 'connection-1',
      name: 'XP',
      accountCount: 1,
      positionCount: 3,
      perimeterSource: 'ACCOUNT_FLAG',
    },
  ],
}

export function stubInvestmentsApi(options: StubOptions = {}) {
  let holdings = (options.holdings ?? HOLDINGS).map((holding) => ({ ...holding }))
  const overview = options.overview ?? OVERVIEW
  const baseItems = options.income?.items ?? INCOME.items
  const importedItems = baseItems.filter((item) => item.source !== 'MANUAL')
  let manualIncomes: InvestmentIncomeItem[] = baseItems
    .filter((item) => item.source === 'MANUAL')
    .map((item) => ({ ...item }))
  let preference: InvestmentPreference | null = options.preference ?? null

  function currentReturns(): InvestmentReturnSeries {
    const base = options.returns ?? RETURN_SERIES
    const reference = preference?.referenceMonthlyRate ?? null
    return {
      ...base,
      preference,
      months: base.months.map((month) => ({
        ...month,
        reference,
        differencePp:
          reference == null || month.rate == null
            ? null
            : (Number(month.rate) - Number(reference)).toFixed(6),
      })),
    }
  }

  function incomeItems(): InvestmentIncomeItem[] {
    return [...importedItems, ...manualIncomes].sort((left, right) =>
      right.date.localeCompare(left.date),
    )
  }

  /** Agrupamento simples para o stub; a regra de produção fica no servidor. */
  function assetsOf(items: InvestmentIncomeItem[], total: number): InvestmentIncome['byAsset'] {
    const groups = new Map<string, InvestmentIncomeItem[]>()
    for (const item of items) {
      const key = item.investmentId ?? item.code ?? ''
      groups.set(key, [...(groups.get(key) ?? []), item])
    }
    return [...groups.values()].map((group) => {
      const amount = group.reduce((sum, item) => sum + Number(item.amount), 0)
      return {
        investmentId: group[0]!.investmentId ?? null,
        investmentName: group[0]!.investmentName ?? null,
        code: group[0]!.code ?? null,
        amount: amount.toFixed(2),
        count: group.length,
        sharePercent: (total === 0 ? 0 : (amount / total) * 100).toFixed(1),
      }
    })
  }

  function currentIncome(from: string | null, to: string | null): InvestmentIncome {
    const items = incomeItems().filter(
      (item) => (!from || item.date >= from) && (!to || item.date <= to),
    )
    const total = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
    const months = new Map<string, { amount: number; count: number }>()
    for (const item of items) {
      const month = item.date.slice(0, 7)
      const entry = months.get(month) ?? { amount: 0, count: 0 }
      entry.amount += Number(item.amount) || 0
      entry.count += 1
      months.set(month, entry)
    }
    const sources = [...new Set(items.map((item) => item.source))]
    const fixedAssets = from || to ? undefined : options.income?.byAsset
    return {
      from: from ?? options.income?.from ?? INCOME.from,
      to: to ?? options.income?.to ?? INCOME.to,
      total: total.toFixed(2),
      source: sources.length > 1 ? 'MIXED' : (sources[0] ?? 'UNAVAILABLE'),
      byMonth: [...months.entries()].map(([month, entry]) => ({
        month,
        amount: entry.amount.toFixed(2),
        count: entry.count,
      })),
      byAsset: fixedAssets ?? assetsOf(items, total),
      items,
    }
  }

  function targetFor(body: Record<string, string>): {
    targetId: string
    targetName: string
    targetCode: string | null
    type: string | null
  } | null {
    if (!body.providerInvestmentId) return null
    const holding = holdings.find((item) => item.id === body.providerInvestmentId)
    if (!holding) return null
    return {
      targetId: holding.id,
      targetName: holding.name ?? 'Posição importada',
      targetCode: holding.code ?? null,
      type: holding.type,
    }
  }

  const mock = vi.fn((input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input)
    const method = init.method ?? 'GET'
    const path = new URL(url, 'http://localhost').pathname.replace('/api/v1', '')

    if (path === '/auth/me') return jsonResponse(USER)
    if (path === '/auth/csrf') return new Response(null, { status: 204 })
    if (path === '/investments/overview') return jsonResponse(overview)
    if (path === '/investments/contributions')
      return jsonResponse(options.contributions ?? CONTRIBUTIONS)
    if (path === '/investments/returns' && method === 'GET') return jsonResponse(currentReturns())
    if (path === '/investments/preferences' && method === 'PUT') {
      const body = JSON.parse(String(init.body)) as Record<string, string>
      const label = String(body.referenceLabel ?? '').trim()
      const rateText = String(body.referenceMonthlyRate ?? '')
        .trim()
        .replace(',', '.')
      const rate = Number(rateText)
      if (!label || rateText === '' || Number.isNaN(rate)) return jsonResponse({}, 422)
      preference = {
        referenceLabel: label,
        referenceMonthlyRate: rate.toFixed(6),
      }
      return jsonResponse(preference)
    }
    if (path === '/investments/perimeter-suggestions') {
      return jsonResponse(options.suggestions ?? PERIMETER_SUGGESTIONS)
    }
    if (path.startsWith('/accounts/') && path.endsWith('/investment') && method === 'PUT') {
      return jsonResponse({})
    }
    if (path === '/investments/history') return jsonResponse(INVESTMENT_HISTORY)
    if (path.startsWith('/wealth/history/')) return jsonResponse(SNAPSHOT_DETAIL)
    if (path === '/investments/income' && method === 'GET') {
      const params = new URL(url, 'http://localhost').searchParams
      return jsonResponse(currentIncome(params.get('from'), params.get('to')))
    }
    if (path === '/investments/holdings') {
      const params = new URL(url, 'http://localhost').searchParams
      const status = params.get('status') ?? 'ALL'
      const assetClass = params.get('assetClass')
      const filtered = holdings.filter((holding) => {
        if (assetClass && holding.assetClass !== assetClass) return false
        if (status === 'ALL') return true
        if (status === 'ACTIVE') return holding.status !== 'CLOSED' && holding.unavailableAt == null
        if (status === 'CLOSED') return holding.status === 'CLOSED'
        if (status === 'UNAVAILABLE') return holding.unavailableAt != null
        return holding.status === status
      })
      return jsonResponse({ items: filtered })
    }
    if (path.startsWith('/investments/holdings/') && method === 'GET') {
      const id = path.split('/').pop()
      const holding = holdings.find((item) => item.id === id)
      return holding ? jsonResponse(holding) : jsonResponse({}, 404)
    }
    if (path === '/investments/income' && method === 'POST') {
      const body = JSON.parse(String(init.body)) as Record<string, string>
      const target = targetFor(body)
      if (!target) return jsonResponse({}, 422)
      const created: InvestmentIncomeItem = {
        id: `income-${manualIncomes.length + 1}`,
        date: body.incomeDate ?? '2026-10-27',
        investmentId: target.targetId,
        investmentName: target.targetName,
        code: target.targetCode,
        type: target.type,
        incomeType: (body.incomeType ?? 'OTHER') as InvestmentIncomeItem['incomeType'],
        amount: body.amount ?? '0.00',
        description: body.description ?? null,
        source: 'MANUAL',
        editable: true,
      }
      manualIncomes = [created, ...manualIncomes]
      return jsonResponse(created, 201)
    }
    if (path.startsWith('/investments/income/') && method === 'PATCH') {
      const id = path.split('/').pop() ?? ''
      const body = JSON.parse(String(init.body)) as Record<string, string>
      const target = targetFor(body)
      if (!target) return jsonResponse({}, 422)
      const existing = manualIncomes.find((item) => item.id === id)
      if (!existing) return jsonResponse({}, 404)
      const updated: InvestmentIncomeItem = {
        ...existing,
        investmentId: target.targetId,
        investmentName: target.targetName,
        code: target.targetCode,
        type: target.type,
        incomeType: (body.incomeType ?? existing.incomeType) as InvestmentIncomeItem['incomeType'],
        date: body.incomeDate ?? existing.date,
        amount: body.amount ?? existing.amount,
        description: body.description ?? existing.description,
      }
      manualIncomes = manualIncomes.map((item) => (item.id === id ? updated : item))
      return jsonResponse(updated)
    }
    if (path.startsWith('/investments/income/') && method === 'DELETE') {
      const id = path.split('/').pop() ?? ''
      manualIncomes = manualIncomes.filter((item) => item.id !== id)
      return new Response(null, { status: 204 })
    }
    if (
      path.startsWith('/investments/holdings/') &&
      path.endsWith('/cost-basis') &&
      method === 'PATCH'
    ) {
      const id = path.split('/')[3]
      const body = JSON.parse(String(init.body)) as Record<string, string | null>
      const holding = holdings.find((item) => item.id === id)
      if (!holding) return jsonResponse({}, 404)
      const manual =
        body.costBasis && String(body.costBasis).trim() !== '' ? Number(body.costBasis) : null
      const provider = holding.amountOriginal == null ? null : Number(holding.amountOriginal)
      const cost = manual ?? provider
      const balance = Number(holding.balance) || 0
      const income = Number(holding.incomeTotal) || 0
      const profit = cost == null ? null : balance + income - cost
      const updated: InvestmentHolding = {
        ...holding,
        manualCostBasis: manual == null ? null : manual.toFixed(2),
        costBasis: cost == null ? null : cost.toFixed(2),
        costBasisSource: manual != null ? 'MANUAL' : provider != null ? 'PROVIDER' : 'UNAVAILABLE',
        estimatedProfit: profit == null ? null : profit.toFixed(2),
        estimatedReturnPercentage:
          profit == null || cost == null || cost <= 0 ? null : ((profit / cost) * 100).toFixed(2),
        userAssetClass: holding.userAssetClass,
      }
      holdings = holdings.map((item) => (item.id === id ? updated : item))
      return new Response(null, { status: 204 })
    }
    if (
      path.startsWith('/investments/holdings/') &&
      path.endsWith('/asset-class') &&
      method === 'PATCH'
    ) {
      const id = path.split('/')[3]
      const body = JSON.parse(String(init.body)) as Record<string, string | null>
      const holding = holdings.find((item) => item.id === id)
      if (!holding) return jsonResponse({}, 404)
      const assetClass = body.assetClass
        ? (String(body.assetClass) as InvestmentHolding['assetClass'])
        : null
      const updated: InvestmentHolding = {
        ...holding,
        userAssetClass: assetClass,
        assetClass: assetClass ?? holding.assetClass,
        classificationSource: assetClass ? 'USER' : holding.classificationSource,
      }
      holdings = holdings.map((item) => (item.id === id ? updated : item))
      return new Response(null, { status: 204 })
    }
    return jsonResponse({}, 404)
  })

  vi.stubGlobal('fetch', mock)
  return mock
}
