import { describe, expect, it } from 'vitest'

import {
  effectiveTransactionFilters,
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

  it('preserva o grupo virtual de fatura sem detalhamento', () => {
    const params = searchParamsFromFilters({
      month: '2026-11',
      categoryId: '00000000-0000-0000-0000-00000000ca7d',
    })
    expect(params.toString()).toContain('categoryId=00000000-0000-0000-0000-00000000ca7d')
    expect(filtersFromSearchParams(params).categoryId).toBe('00000000-0000-0000-0000-00000000ca7d')
  })

  it('prefixo só aparece na URL quando desativado', () => {
    expect(searchParamsFromFilters({ q: 'mercado' }).toString()).not.toContain('prefix')
    expect(searchParamsFromFilters({ prefix: 'false' }).toString()).toContain('prefix=false')
  })

  it('preserva o filtro Ignoradas na URL e no recorte', () => {
    const params = searchParamsFromFilters({ excludedFromAnalysis: 'true', from: '2026-11-01' })
    expect(params.get('excludedFromAnalysis')).toBe('true')
    const restored = filtersFromSearchParams(params)
    expect(restored.excludedFromAnalysis).toBe('true')
    expect(effectiveTransactionFilters(restored).excludedFromAnalysis).toBe(true)
    expect(searchParamsFromFilters({ excludedFromAnalysis: 'false' }).toString()).toContain(
      'excludedFromAnalysis=false',
    )
    expect(filterCount({ excludedFromAnalysis: 'true' })).toBe(1)
  })

  it('preserva a tag na URL, no recorte efetivo e na contagem de filtros', () => {
    const params = searchParamsFromFilters({ tagId: 'tag-1', month: '2026-10' })
    expect(params.get('tagId')).toBe('tag-1')
    const restored = filtersFromSearchParams(params)
    expect(restored.tagId).toBe('tag-1')
    expect(effectiveTransactionFilters(restored).tagId).toBe('tag-1')
    expect(filterCount({ tagId: 'tag-1' })).toBe(1)
    expect(hasActiveFilters({ q: 'café', tagId: 'tag-1' })).toBe(true)
  })

  it('conta filtros ativos sem confundir busca com filtro', () => {
    expect(hasActiveFilters({ q: 'mercado' })).toBe(false)
    expect(hasActiveFilters({ q: 'mercado', type: 'DEBIT' })).toBe(true)
    expect(filterCount({ q: 'mercado', type: 'DEBIT' })).toBe(2)
  })
})

it.each([
  ['month=2024-02&q=café&categoryId=c', '2024-02-01', '2024-02-29', 2],
  ['to=2024-02-12&q=café&categoryId=c', undefined, '2024-02-12', 3],
  ['month=2024-02&range=all&q=café&categoryId=c', undefined, undefined, 3],
])('deriva o recorte de %s', (query, from, to, count) => {
  const filters = filtersFromSearchParams(new URLSearchParams(query))
  const criteria = effectiveTransactionFilters(filters)
  expect(criteria).toMatchObject({ from, to, q: 'café', categoryId: 'c' })
  expect(criteria).not.toHaveProperty('month')
  expect(criteria).not.toHaveProperty('range')
  expect(filterCount(filters)).toBe(count)
  expect(filtersFromSearchParams(searchParamsFromFilters(filters))).toEqual(filters)
})
