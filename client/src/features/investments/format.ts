/** Formatação de apresentação de investimentos; valores autoritativos vêm do servidor. */
import {
  formatDate as formatDateShared,
  formatMoney as formatMoneyShared,
  formatNumber,
} from '@/lib/format'

export function formatMoney(value: string | null | undefined): string {
  return formatMoneyShared(value, 'BRL')
}

export function formatQuantity(value: string | null | undefined): string {
  return formatNumber(value, { fallback: 'Não informada', maximumFractionDigits: 8 })
}

/** Preço unitário de posição importada, respeitando a moeda informada. */
export function formatUnitPrice(
  value: string | null | undefined,
  currency: string | null | undefined,
): string {
  return formatMoneyShared(value, currency || 'BRL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  })
}

/** Data de referência é um dia civil; não sofre deslocamento de fuso. */
export function formatReferenceDate(value: string | null | undefined): string {
  return formatDateShared(value, { fallback: 'Não informada' })
}

/** Dia e mês de uma data civil ISO, sem deslocamento de fuso. */
export function formatDayMonth(value: string): string {
  return `${value.slice(8, 10)}/${value.slice(5, 7)}`
}

/** Lançamento de origem de um provento, com retorno para a aba Proventos. */
export function incomeTransactionHref(transactionId: string): string {
  const params = new URLSearchParams({ transactionId, returnTo: '/investments?tab=income' })
  return `/transactions?${params.toString()}`
}

/** Taxa mensal em pontos percentuais, com duas casas na apresentação. */
export function formatReturnRate(value: string | null | undefined): string {
  if (value == null) return 'Indisponível'
  return `${formatNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

/** Diferença em pontos percentuais, com sinal explícito quando diferente de zero. */
export function formatPoints(value: string | null | undefined): string {
  if (value == null) return 'Indisponível'
  const positive = !value.startsWith('-') && Number(value) > 0
  return `${formatNumber(value, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: positive ? 'always' : 'auto',
  })} p.p.`
}

/** Soma mensal para os rótulos do gráfico, sem arredondar o valor autoritativo. */
export function monthLabel(month: string): string {
  const [year, number] = month.split('-')
  const names = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  const index = Number(number) - 1
  return index >= 0 && index < 12 ? `${names[index]}/${year}` : month
}
