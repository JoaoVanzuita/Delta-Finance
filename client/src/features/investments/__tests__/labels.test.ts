import { describe, expect, it } from 'vitest'

import { INCOME_SOURCE_LABELS, summarySourceLabel } from '@/features/investments/labels'

describe('rótulos de origem dos proventos', () => {
  it('nomeia as três origens', () => {
    expect(INCOME_SOURCE_LABELS).toEqual({
      PROVIDER: 'Instituição',
      MANUAL: 'Manual',
      BANK: 'Conta de investimento',
    })
  })

  it('resume a origem e oculta o rótulo sem proventos', () => {
    expect(summarySourceLabel('BANK')).toBe('Conta de investimento')
    expect(summarySourceLabel('PROVIDER')).toBe('Instituição')
    expect(summarySourceLabel('MIXED')).toBe('Mais de uma origem')
    expect(summarySourceLabel('UNAVAILABLE')).toBeNull()
  })
})
