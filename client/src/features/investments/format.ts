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
