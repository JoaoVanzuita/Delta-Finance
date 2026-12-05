import { describe, expect, it } from 'vitest'
import { analysisDateLabel } from '@/lib/analysisDate'

describe('analysisDateLabel', () => {
  it('não mostra texto para lançamento em conta', () => {
    expect(analysisDateLabel('POSTED', '2026-11-12')).toBeNull()
    expect(analysisDateLabel(undefined, '2026-11-12')).toBeNull()
  })

  it('identifica o vencimento da fatura e o previsto', () => {
    expect(analysisDateLabel('INVOICE_DUE', '2026-11-05')).toBe('Fatura vence 05/11')
    expect(analysisDateLabel('PREDICTED_DUE', '2026-12-05')).toBe('Vencimento previsto 05/12')
  })

  it('marca data estimada e fatura oficial', () => {
    expect(analysisDateLabel('ESTIMATED_PURCHASE', '2026-11-15')).toBe('Data estimada')
    expect(analysisDateLabel('OFFICIAL_DUE', '2026-09-05')).toBe('Fatura do banco · vence 05/09')
  })
})
