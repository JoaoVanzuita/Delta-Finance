import { describe, expect, it } from 'vitest'

import {
  categoryDisplayName,
  monthResultVerdict,
  type MonthResultVerdictInput,
} from '@/features/dashboard/format'
import { formatMoney } from '@/lib/format'

describe('nome de categoria no dashboard', () => {
  it('diferencia categorias bidirecionais pelo sentido do gráfico', () => {
    expect(categoryDisplayName('Outros', 'EXPENSE')).toBe('Outros gastos')
    expect(categoryDisplayName('Outros', 'INCOME')).toBe('Outras receitas')
    expect(categoryDisplayName('Transferências externas', 'EXPENSE')).toBe(
      'Transferências externas (saídas)',
    )
    expect(categoryDisplayName('Transferências externas', 'INCOME')).toBe(
      'Transferências externas (entradas)',
    )
    expect(categoryDisplayName('Sem categoria', 'EXPENSE')).toBe('Sem categoria (despesas)')
    expect(categoryDisplayName('Sem categoria', 'INCOME')).toBe('Sem categoria (receitas)')
  })

  it('mantém categorias exclusivas sem alteração', () => {
    expect(categoryDisplayName('Alimentação', 'EXPENSE')).toBe('Alimentação')
    expect(categoryDisplayName('Salário', 'INCOME')).toBe('Salário')
    expect(categoryDisplayName('Rendimentos de investimentos', 'INCOME')).toBe(
      'Rendimentos de investimentos',
    )
  })
})

describe('veredito do resultado do mês', () => {
  const base: MonthResultVerdictInput = {
    month: '2026-11',
    mode: 'month',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    income: '3000.00',
    result: '407.00',
    hidden: false,
    empty: false,
    coverage: 'COMPLETE',
    formatMoney: (value) => formatMoney(value),
  }

  it('distingue sobra, déficit e equilíbrio', () => {
    expect(monthResultVerdict(base).headline).toMatch(/Em novembro sobraram R\$\s*407,00/)
    expect(monthResultVerdict({ ...base, result: '-640.00' }).headline).toMatch(
      /Em novembro você gastou R\$\s*640,00 a mais do que recebeu/,
    )
    expect(monthResultVerdict({ ...base, result: '0.00' }).headline).toBe(
      'Em novembro entrou o mesmo que saiu',
    )
  })

  it('distingue vazio, desconhecido, parcial e oculto', () => {
    expect(monthResultVerdict({ ...base, empty: true }).headline).toBe(
      'Sem movimentações neste mês',
    )
    expect(monthResultVerdict({ ...base, coverage: 'UNKNOWN' }).headline).toBe(
      'Saiu e Sobrou indisponíveis por falta de cobertura',
    )
    const partial = monthResultVerdict({ ...base, coverage: 'PARTIAL' })
    expect(partial.showAmounts).toBe(true)
    expect(partial.tone).toBe('positive')
    expect(monthResultVerdict({ ...base, hidden: true }).headline).toBe('Resultado do mês oculto')
  })

  it('nomeia o período efetivo fora do modo mensal', () => {
    expect(
      monthResultVerdict({
        ...base,
        mode: 'week',
        periodStart: '2026-10-26',
        periodEnd: '2026-11-01',
      }).headline,
    ).toContain('Na semana de')
    expect(
      monthResultVerdict({
        ...base,
        mode: 'year',
        periodStart: '2026-01-01',
        periodEnd: '2026-12-31',
      }).headline,
    ).toContain('Em 2026')
    expect(
      monthResultVerdict({ ...base, mode: 'interval', periodStart: '2026-11-05' }).headline,
    ).toContain('No período de')
  })
})
