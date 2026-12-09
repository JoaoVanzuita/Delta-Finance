/** Formatação local do dashboard; valores e datas autoritativos vêm do servidor. */
import {
  formatCivilMonth,
  formatDate as formatDateShared,
  formatDateTime as formatDateTimeShared,
  formatMoney as formatMoneyShared,
} from '@/lib/format'

export function formatDate(value: string | null | undefined): string {
  return formatDateShared(value, { fallback: 'Data não informada' })
}

export function formatDateTime(value: string | null | undefined): string {
  return formatDateTimeShared(value, { fallback: 'Sem sincronização registrada' })
}

export function formatPeriodLabel(start: string, end: string): string {
  return `${formatDate(start)} a ${formatDate(end)}`
}

/** Nome do mês civil sem o ano, para o veredito em português. */
export function monthName(month: string): string {
  return formatCivilMonth(month).split(' de ')[0] ?? formatCivilMonth(month)
}

export type ResultPeriodMode = 'month' | 'week' | 'year' | 'interval'

export type ResultCoverage = 'COMPLETE' | 'PARTIAL' | 'UNKNOWN'

export interface MonthResultVerdictInput {
  readonly month: string
  readonly mode: ResultPeriodMode
  readonly periodStart: string
  readonly periodEnd: string
  readonly income: string
  readonly result: string
  readonly hidden: boolean
  readonly empty: boolean
  readonly coverage?: ResultCoverage | null
  /** Formatador de moeda já sensível à máscara; não é chamado quando oculto. */
  readonly formatMoney: (value: string) => string
}

export interface MonthResultVerdict {
  readonly tone: 'positive' | 'negative' | 'neutral' | 'unknown'
  readonly headline: string
  readonly periodLabel: string
  readonly showAmounts: boolean
}

function periodPhrase(input: MonthResultVerdictInput): string {
  switch (input.mode) {
    case 'month':
      return `Em ${monthName(input.month)}`
    case 'week':
      return `Na semana de ${formatDate(input.periodStart)} a ${formatDate(input.periodEnd)}`
    case 'year':
      return `Em ${input.periodStart.slice(0, 4)}`
    default:
      return `No período de ${formatDate(input.periodStart)} a ${formatDate(input.periodEnd)}`
  }
}

function emptyPhrase(mode: ResultPeriodMode): string {
  switch (mode) {
    case 'month':
      return 'Sem movimentações neste mês'
    case 'week':
      return 'Sem movimentações nesta semana'
    case 'year':
      return 'Sem movimentações neste ano'
    default:
      return 'Sem movimentações neste período'
  }
}

/**
 * Frase-veredito do mês. A decisão usa apenas o sinal de `result`; os montantes são formatados
 * pelo chamador, que aplica a máscara. Com valores ocultos, a frase fica neutra e não revela sinal.
 */
export function monthResultVerdict(input: MonthResultVerdictInput): MonthResultVerdict {
  const periodLabel =
    input.mode === 'month'
      ? formatCivilMonth(input.month)
      : input.mode === 'year'
        ? input.periodStart.slice(0, 4)
        : formatPeriodLabel(input.periodStart, input.periodEnd)
  if (input.hidden) {
    return {
      tone: 'neutral',
      headline: input.mode === 'month' ? 'Resultado do mês oculto' : 'Resultado do período oculto',
      periodLabel,
      showAmounts: false,
    }
  }
  if (input.coverage === 'UNKNOWN') {
    return {
      tone: 'unknown',
      headline: 'Saiu e Sobrou indisponíveis por falta de cobertura',
      periodLabel,
      showAmounts: false,
    }
  }
  if (input.empty) {
    return {
      tone: 'neutral',
      headline: emptyPhrase(input.mode),
      periodLabel,
      showAmounts: false,
    }
  }
  const result = Number(input.result)
  const prefix = periodPhrase(input)
  if (result > 0) {
    return {
      tone: 'positive',
      headline: `${prefix} sobraram ${input.formatMoney(input.result)}`,
      periodLabel,
      showAmounts: true,
    }
  }
  if (result < 0) {
    const magnitude = input.result.startsWith('-') ? input.result.slice(1) : input.result
    return {
      tone: 'negative',
      headline: `${prefix} você gastou ${input.formatMoney(magnitude)} a mais do que recebeu`,
      periodLabel,
      showAmounts: true,
    }
  }
  return {
    tone: 'neutral',
    headline: `${prefix} entrou o mesmo que saiu`,
    periodLabel,
    showAmounts: true,
  }
}

/** Formatação de moeda para o helper em contextos sem o provider (testes puros). */
export function defaultMoneyFormatter(value: string): string {
  return formatMoneyShared(value)
}

/**
 * Categorias que existem nos dois sentidos (entradas e saídas) recebem um
 * rótulo específico no gráfico para não parecer que o valor do outro sentido
 * está sendo somado. O nome canônico continua sendo usado para ícone/cor.
 */
export function categoryDisplayName(name: string, direction: 'EXPENSE' | 'INCOME'): string {
  if (name === 'Outros') {
    return direction === 'INCOME' ? 'Outras receitas' : 'Outros gastos'
  }
  // R8: o Pix recebido entra como receita de terceiros, sem nome próprio de categoria.
  if (name === 'Pix e transferências') {
    return direction === 'INCOME' ? 'Outras receitas' : 'Pix e transferências'
  }
  if (name === 'Sem categoria') {
    return direction === 'INCOME' ? 'Sem categoria (receitas)' : 'Sem categoria (despesas)'
  }
  return name
}

export function isStale(value: string | null | undefined, now = Date.now()): boolean {
  if (!value) return true
  const reference = new Date(value).getTime()
  if (Number.isNaN(reference)) return true
  return now - reference > 24 * 60 * 60 * 1000
}
