import { describe, expect, it } from 'vitest'

import {
  buildExtratoSections,
  dayTitle,
  invoiceGroupTitle,
  transferRoute,
} from '@/features/transactions/extrato'
import type { Transaction } from '@/lib/api/finance'

function tx(partial: Partial<Transaction>): Transaction {
  return {
    id: 'a',
    accountId: 'acc',
    source: 'IMPORTED',
    type: 'DEBIT',
    status: 'POSTED',
    postedOn: '2026-10-20',
    amount: '-10.00',
    currency: 'BRL',
    description: 'x',
    excludedFromAnalysis: false,
    ...partial,
  } as Transaction
}

describe('transferRoute', () => {
  const names = new Map([
    ['nu', 'Nubank'],
    ['xp', 'XP'],
  ])

  it('mostra origem → destino conforme a direção', () => {
    const out = tx({
      accountId: 'nu',
      transfer: { direction: 'OUT', counterpartKind: 'ACCOUNT', counterpartAccountId: 'xp' },
    })
    const incoming = tx({
      accountId: 'xp',
      transfer: { direction: 'IN', counterpartKind: 'ACCOUNT', counterpartAccountId: 'nu' },
    })
    expect(transferRoute(out, names)).toBe('Nubank → XP')
    expect(transferRoute(incoming, names)).toBe('Nubank → XP')
  })

  it('nomeia cofrinho e conta fora do app, e ignora lançamentos comuns', () => {
    expect(
      transferRoute(
        tx({ accountId: 'nu', transfer: { direction: 'IN', counterpartKind: 'RESERVE' } }),
        names,
      ),
    ).toBe('Cofrinho → Nubank')
    expect(
      transferRoute(
        tx({ accountId: 'nu', transfer: { direction: 'OUT', counterpartKind: 'UNCONNECTED' } }),
        names,
      ),
    ).toBe('Nubank → Outra conta')
    expect(transferRoute(tx({ accountId: 'nu' }), names)).toBeNull()
  })
})

describe('extrato', () => {
  it('nomeia o dia como Hoje, Ontem ou "seg, 14 out"', () => {
    expect(dayTitle('2026-10-14', '2026-10-14')).toBe('Hoje')
    expect(dayTitle('2026-10-13', '2026-10-14')).toBe('Ontem')
    expect(dayTitle('2026-10-12', '2026-10-14')).toBe('seg, 12 out')
  })

  it('agrupa compras do mesmo cartão e vencimento no dia do vencimento', () => {
    const sections = buildExtratoSections([
      tx({
        id: '1',
        accountId: 'card',
        postedOn: '2026-10-05',
        invoiceDueDate: '2026-10-15',
        amount: '-100.00',
      }),
      tx({
        id: '2',
        accountId: 'card',
        postedOn: '2026-10-06',
        invoiceDueDate: '2026-10-15',
        amount: '-20.50',
      }),
      tx({
        id: '3',
        accountId: 'other',
        postedOn: '2026-10-06',
        invoiceDueDate: '2026-10-15',
        amount: '-5.00',
      }),
      tx({ id: '4', postedOn: '2026-10-15', amount: '300.00', type: 'CREDIT' }),
    ])

    expect(sections.map((section) => section.date)).toEqual(['2026-10-15'])
    const kinds = sections[0]?.entries.map((entry) => entry.kind)
    expect(kinds).toEqual(['invoice', 'invoice', 'transaction'])
    const card = sections[0]?.entries.find(
      (entry) => entry.kind === 'invoice' && entry.accountId === 'card',
    )
    expect(card && card.kind === 'invoice' ? card.total : null).toBe('-120.50')
    expect(card && card.kind === 'invoice' ? card.items.length : 0).toBe(2)
    expect(sections[0]?.total).toBe('174.50')
  })

  it('não soma ignoradas nem outra moeda no total do dia', () => {
    const [section] = buildExtratoSections([
      tx({ id: '1', amount: '-10.00' }),
      tx({ id: '2', amount: '-40.00', excludedFromAnalysis: true }),
      tx({ id: '3', amount: '-9.00', currency: 'USD' }),
    ])
    expect(section?.total).toBe('-10.00')
  })

  it('rotula a fatura e sinaliza contagem parcial', () => {
    expect(invoiceGroupTitle('Nubank', '2026-10-15', 3, false)).toBe(
      'Fatura Nubank · vence 15/10 · 3 compras',
    )
    expect(invoiceGroupTitle('Nubank', '2026-10-15', 1, false)).toContain('1 compra')
    expect(invoiceGroupTitle('Nubank', '2026-10-15', 100, true)).toContain('100+ compras')
  })
})
