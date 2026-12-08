/**
 * Chaves de consulta compartilhadas.
 *
 * Prefixos são intencionais: invalidar `['transactions']` atualiza todas as
 * variações de filtro, e `['invoices']` atualiza a lista de qualquer cartão.
 * Nenhum dado financeiro é armazenado aqui.
 */
export const queryKeys = {
  accounts: ['accounts'] as const,
  account: (id: string) => ['account', id] as const,
  accountReservedBalances: (id: string) => ['account', id, 'reserved-balances'] as const,
  accountCashSummary: (id: string, from: string, to: string) =>
    ['account', id, 'cash-summary', from, to] as const,
  reservedBalanceHistory: (id: string) => ['wealth', 'reserved-balance', id, 'history'] as const,
  accountPrefix: ['account'] as const,

  transactions: ['transactions'] as const,
  transactionFilters: (filters: Record<string, unknown>) => ['transactions', filters] as const,
  transactionSearch: (filters: Record<string, unknown>) =>
    ['transactions', 'search', filters] as const,
  transactionSummary: (filters: Record<string, unknown>) =>
    ['transactions', 'summary', filters] as const,
  transferCandidates: (id: string) => ['transactions', id, 'transfer-candidates'] as const,
  transactionDetail: (id: string) => ['transactions', 'detail', id] as const,
  transactionCategoryHistory: (id: string) => ['transactions', 'category-history', id] as const,
  categorizationRules: ['categorizationRules'] as const,
  categorizationRule: (id: string) => ['categorizationRules', id] as const,
  categorizationBatch: (id: string) => ['categorizationBatches', id] as const,
  categorizationBatchItems: (id: string) => ['categorizationBatches', id, 'items'] as const,
  categorizationBatchItemsFull: (id: string) =>
    ['categorizationBatches', id, 'items', 'full'] as const,
  categorizationBatchPreview: (request: unknown) =>
    ['categorizationBatches', 'preview', request] as const,
  categorizationRulePreview: (id: string) => ['categorizationRules', id, 'preview'] as const,
  transactionRefundOriginals: (accountId: string) =>
    ['transactions', 'refund-originals', accountId] as const,
  transactionReconciliation: ['transactions', 'reconciliation'] as const,
  invoiceTransactions: (cardAccountId: string | undefined) =>
    ['transactions', 'card', cardAccountId] as const,
  invoiceItems: (cardAccountId: string | undefined) =>
    ['transactions', 'invoice-items', cardAccountId] as const,

  cards: ['cards'] as const,
  cardOverview: ['cards', 'overview'] as const,
  cardInstallments: (invoiceIds: string) => ['cards', 'installments', invoiceIds] as const,

  invoices: ['invoices'] as const,
  invoicesByCard: (accountId: string) => ['invoices', accountId] as const,
  cardMonthInvoice: (accountId: string, month: string, invoiceId?: string) =>
    ['invoices', accountId, 'month', month, invoiceId ?? ''] as const,
  invoice: (id: string) => ['invoice', id] as const,
  invoicePrefix: ['invoice'] as const,
  invoiceItemCorrections: (itemId: string) => ['invoiceItemCorrections', itemId] as const,

  categories: ['categories'] as const,
  tags: ['tags'] as const,
  tagsIncludingArchived: ['tags', 'archived'] as const,

  dashboardSummary: ['dashboard-summary'] as const,
  dashboardCategories: ['dashboard-categories'] as const,
  dashboardTimeseries: ['dashboard-timeseries'] as const,
  dashboardEntries: ['dashboard-entries'] as const,
  dashboardSummaryFor: (filters: unknown) => ['dashboard-summary', filters] as const,
  dashboardCategoriesFor: (filters: unknown, kind: string) =>
    ['dashboard-categories', filters, kind] as const,
  dashboardTimeseriesFor: (filters: unknown) => ['dashboard-timeseries', filters] as const,
  dashboardEntriesFor: (kind: string, filters: unknown) =>
    ['dashboard-entries', kind, filters] as const,

  budgets: ['budgets'] as const,
  budgetMonth: (month: string) => ['budgets', 'month', month] as const,
  budgetLimits: (month: string) => ['budgets', 'limits', month] as const,
  budgetEntries: (
    month: string,
    scope: string,
    categoryId: string,
    view: string,
    revision: string,
  ) => ['budgets', 'entries', month, scope, categoryId, view, revision] as const,
  budgetEntriesPrefix: ['budgets', 'entries'] as const,

  recurring: ['recurring'] as const,
  recurringSettings: ['recurring', 'settings'] as const,
  recurringRules: ['recurring', 'rules'] as const,
  recurringRuleHistory: (id: string) => ['recurring', 'history', id] as const,
  recurringAgenda: (filters: unknown) => ['recurring', 'agenda', filters] as const,
  recurringSummary: (month: string) => ['recurring', 'summary', month] as const,
  recurringOccurrence: (id: string) => ['recurring', 'occurrence', id] as const,
  recurringCandidates: (id: string, search: unknown) =>
    ['recurring', 'candidates', id, search] as const,

  internalMatches: ['internalMatches'] as const,
  syncStatus: ['syncStatus'] as const,
  syncRuns: ['syncRuns'] as const,
  integration: ['integration'] as const,
  connections: ['connections'] as const,
  connectionQuality: (id?: string) => ['connectionQuality', id ?? 'all'] as const,

  investments: ['investments'] as const,
  investmentOverview: ['investments', 'overview'] as const,
  investmentHoldings: (status?: string, assetClass?: string) =>
    ['investments', 'holdings', status ?? '', assetClass ?? ''] as const,
  investmentIncome: ['investments', 'income'] as const,
  investmentIncomeWindow: (from: string, to: string) =>
    ['investments', 'income', from, to] as const,
  investmentHistory: ['investments', 'history'] as const,
  investmentHistoryRange: (range: unknown) => ['investments', 'history', range] as const,
  investmentHoldingsPositions: (status?: string, assetClass?: string) =>
    ['investments', 'holdings', status ?? '', assetClass ?? '', 'positions'] as const,
  investmentHoldingsActive: ['investments', 'holdings', 'ACTIVE', '', 'active'] as const,
  investmentContributions: (months: unknown) => ['investments', 'contributions', months] as const,
  investmentReturns: (from: string, to: string, assetClass?: string) =>
    ['investments', 'returns', from, to, assetClass ?? ''] as const,
  investmentPreference: ['investments', 'preference'] as const,
  investmentPerimeterSuggestions: ['investments', 'perimeter-suggestions'] as const,

  wealth: ['wealth'] as const,
  wealthOverview: ['wealth', 'overview'] as const,
  wealthManualItems: ['wealth', 'manual-items'] as const,
  wealthHistory: ['wealth', 'history'] as const,
  wealthHistoryRange: (range: unknown) => ['wealth', 'history', range] as const,
  wealthSnapshot: (id: string | null | undefined) => ['wealth', 'history', id] as const,

  goals: ['goals'] as const,
  goalProgress: (id: string) => ['goals', id, 'progress'] as const,
  goalInvestmentSources: ['investments', 'goal-sources'] as const,
  goalManualSources: ['wealth', 'manual', 'goal-sources'] as const,
} as const
