import { describe, expect, it } from 'vitest'

import {
  filterCount,
  filtersFromSearchParams,
  hasActiveFilters,
  searchParamsFromFilters,
} from '@/features/transactions/filters'

describe('filtros de transações', () => {
  it('serializa e restaura q, prefixo, moeda e sem categoria', () => {
    const params = searchParamsFromFilters({
      q: 'padaria central',
      prefix: 'false',
      currency: 'BRL',
      uncategorized: 'true',
      from: '2026-10-01',
    })
    const restored = filtersFromSearchParams(params)
    expect(restored.q).toBe('padaria central')
    expect(restored.prefix).toBe('false')
    expect(restored.currency).toBe('BRL')
    expect(restored.uncategorized).toBe('true')
    expect(restored.from).toBe('2026-10-01')
  })

  it('mantém categoria e sem categoria mutuamente exclusivos', () => {
    const params = searchParamsFromFilters({
      categoryId: 'cat-1',
      uncategorized: 'true',
    })
    const restored = filtersFromSearchParams(params)
    expect(restored.uncategorized).toBe('true')
    expect(restored.categoryId).toBeUndefined()
    expect(params.toString()).not.toContain('categoryId')
  })

  it('prefixo só aparece na URL quando desativado', () => {
    expect(searchParamsFromFilters({ q: 'mercado' }).toString()).not.toContain('prefix')
    expect(searchParamsFromFilters({ prefix: 'false' }).toString()).toContain('prefix=false')
  })

  it('conta filtros ativos sem confundir busca com filtro', () => {
    expect(hasActiveFilters({ q: 'mercado' })).toBe(false)
    expect(hasActiveFilters({ q: 'mercado', type: 'DEBIT' })).toBe(true)
    expect(filterCount({ q: 'mercado', type: 'DEBIT' })).toBe(2)
  })
})
