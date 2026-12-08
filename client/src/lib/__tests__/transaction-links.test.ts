import { describe, expect, it } from 'vitest'

import { readMonthPeriod } from '@/lib/month/useMonthParam'
import { transactionSliceParams, transactionsPath } from '@/lib/transaction-links'

describe('transactionsPath', () => {
  it.each([
    {
      descricao: 'categoria e mês',
      slice: { categoryId: 'cat-1', month: '2026-11' },
      esperado: '/transactions?month=2026-11&categoryId=cat-1',
    },
    {
      descricao: 'tag',
      slice: { tagId: 'tag-1', month: '2026-11' },
      esperado: '/transactions?month=2026-11&tagId=tag-1',
    },
    {
      descricao: 'conta',
      slice: { accountId: 'acc-1', month: '2026-11' },
      esperado: '/transactions?month=2026-11&accountId=acc-1',
    },
    {
      descricao: 'recorte sem filtros',
      slice: {},
      esperado: '/transactions',
    },
    {
      descricao: 'categoria sem categoria',
      slice: { uncategorized: true, categoryId: 'cat-1', month: '2026-11' },
      esperado: '/transactions?month=2026-11&uncategorized=true',
    },
  ])('constrói o link de $descricao', ({ slice, esperado }) => {
    expect(transactionsPath(slice)).toBe(esperado)
  })

  it('preserva o mês entre rotas, mesmo com outros filtros', () => {
    const origem = transactionSliceParams({ categoryId: 'cat-1', month: '2026-03' })
    const referencia = readMonthPeriod(origem, 'transactions')
    expect(referencia).toEqual({ mode: 'month', month: '2026-03' })

    const destino = new URLSearchParams(origem)
    destino.set('tagId', 'tag-1')
    expect(destino.get('month')).toBe('2026-03')
    expect(readMonthPeriod(destino, 'transactions')).toEqual({ mode: 'month', month: '2026-03' })
  })

  it('aceita recorte vazio e nulo sem gerar parâmetro vazio', () => {
    expect(transactionsPath({ categoryId: null, tagId: null, accountId: null, month: null })).toBe(
      '/transactions',
    )
  })
})
