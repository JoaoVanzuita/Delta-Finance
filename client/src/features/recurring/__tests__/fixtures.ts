import { expect } from 'vitest'

import type {
  RecurringOccurrence,
  RecurringOccurrenceDetail,
  RecurringPreview,
  RecurringRule,
  RecurringTransaction,
} from '@/lib/api/finance'

export const occurrence: RecurringOccurrence = {
  id: 'occ-1',
  ruleId: 'rule-1',
  name: 'Aluguel',
  state: 'OVERDUE',
  expectedOn: '2027-05-05',
  amountMode: 'FIXED',
  amount: '1000.00',
  currency: 'BRL',
  direction: 'EXPENSE',
  accountId: 'acc-1',
  account: { id: 'acc-1', name: 'Conta principal' },
  category: null,
  version: 1,
  inAgenda: true,
  status: 'OVERDUE',
  skipped: false,
}

export const transaction: RecurringTransaction = {
  id: 'tx-1',
  status: 'POSTED',
  postedOn: '2027-05-06',
  effectiveAmount: '-980.00',
  currency: 'BRL',
  direction: 'EXPENSE',
  account: { id: 'acc-1', name: 'Conta principal' },
  category: null,
  description: 'Débito sintético',
  source: 'MANUAL',
}

export const preview: RecurringPreview = {
  mode: 'SUGGESTED',
  occurrence,
  transaction,
  impact: {
    month: '2027-05',
    direction: 'EXPENSE',
    currency: 'BRL',
    scope: 'MONTH_ALL',
    before: { knownAmount: '1200.00', openCount: 2, unknownCount: 0, partial: false },
    after: { knownAmount: '200.00', openCount: 1, unknownCount: 0, partial: false },
    difference: { magnitude: '20.00', relation: 'LOWER' },
  },
  reviewToken: 'token-1',
}

export const rule: RecurringRule = {
  id: 'rule-1',
  version: 1,
  state: 'ACTIVE',
  effectiveOn: '2027-04-01',
  name: 'Aluguel',
  direction: 'EXPENSE',
  accountId: 'acc-1',
  account: { id: 'acc-1', name: 'Conta principal' },
  currency: 'BRL',
  categoryId: null,
  category: null,
  frequency: 'MONTHLY',
  firstExpectedOn: '2027-04-05',
  amountMode: 'FIXED',
  amount: '1000.00',
  nextExpectedOn: '2027-05-05',
  generatedFrom: null,
  generatedThrough: null,
  actions: ['EDIT', 'PAUSE', 'END'],
}

export function detail(
  overrides: Partial<RecurringOccurrenceDetail> = {},
): RecurringOccurrenceDetail {
  return {
    occurrence,
    match: null,
    transaction: null,
    returnsToAgendaOnUndo: true,
    extract: null,
    decisions: [],
    ...overrides,
  }
}

/**
 * Corpus de FR-011: nada disso pode aparecer no texto escrito pelo produto. "Conta fixa" e
 * "Não pagar este mês" são o vocabulário da feature 032 e saíram da lista.
 */
const FORBIDDEN =
  /inventad|não inventa|não é tratada como zero|não são tratadas|nada é alterado|obrigação local|autoritativo|domínio|frescor|evidência|consentimento|snapshot|perímetro|índice|atribuição|quitação|recorte|fallback|backfill|taxonomia|posiç(ão|ões)|\bite(m|ns)\b|transaç(ão|ões)|Não informado|Vencida|Em atraso|Inadimplente|Saldo|Nada por aqui|Dar baixa|Excluir tudo|Melhor escolha|automaticamente/i

export function expectCleanCopy(element: HTMLElement = document.body) {
  expect(element.textContent ?? '').not.toMatch(FORBIDDEN)
}
