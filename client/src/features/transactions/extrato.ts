import type { Transaction } from '@/lib/api/finance'
import { addDecimals, formatWeekdayDay, todayIsoDate } from '@/lib/format'

/**
 * Montagem da lista do Extrato (F31): dias com total e compras de cartão agrupadas por fatura.
 *
 * O agrupamento por fatura é do cliente (decisão Q3): compra de cartão é a que traz
 * `invoiceDueDate`; cada par cartão + vencimento vira uma linha no dia do vencimento.
 */

export interface InvoiceGroup {
  readonly kind: 'invoice'
  readonly key: string
  readonly accountId: string
  readonly dueDate: string
  readonly items: readonly Transaction[]
  readonly total: string
}

export interface TransactionEntry {
  readonly kind: 'transaction'
  readonly transaction: Transaction
}

export type ExtratoEntry = InvoiceGroup | TransactionEntry

export interface ExtratoSection {
  readonly date: string
  readonly entries: readonly ExtratoEntry[]
  /** Soma assinada do que conta no dia (BRL, sem as ignoradas nas análises). */
  readonly total: string
}

function countsInDay(transaction: Transaction): boolean {
  return !transaction.excludedFromAnalysis && transaction.currency === 'BRL'
}

function byDateDesc(left: Transaction, right: Transaction): number {
  return right.postedOn.localeCompare(left.postedOn) || right.id.localeCompare(left.id)
}

export function buildExtratoSections(transactions: readonly Transaction[]): ExtratoSection[] {
  const ordered = [...transactions].sort(byDateDesc)
  interface Day {
    invoices: Map<string, Transaction[]>
    singles: Transaction[]
  }
  const days = new Map<string, Day>()
  const dayOf = (date: string) => {
    const current: Day = days.get(date) ?? { invoices: new Map(), singles: [] }
    days.set(date, current)
    return current
  }
  for (const transaction of ordered) {
    if (transaction.invoiceDueDate) {
      const day = dayOf(transaction.invoiceDueDate)
      const key = `${transaction.accountId}|${transaction.invoiceDueDate}`
      day.invoices.set(key, [...(day.invoices.get(key) ?? []), transaction])
    } else {
      dayOf(transaction.postedOn).singles.push(transaction)
    }
  }
  return [...days.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([date, day]) => {
      const groups: InvoiceGroup[] = [...day.invoices.entries()].map(([key, items]) => ({
        kind: 'invoice',
        key,
        accountId: items[0]?.accountId ?? '',
        dueDate: date,
        items,
        total: addDecimals(items.filter(countsInDay).map((item) => item.amount)),
      }))
      const entries: ExtratoEntry[] = [
        ...groups,
        ...day.singles.map((transaction): ExtratoEntry => ({ kind: 'transaction', transaction })),
      ]
      const counted = [...day.singles, ...[...day.invoices.values()].flat()].filter(countsInDay)
      return { date, entries, total: addDecimals(counted.map((item) => item.amount)) }
    })
}

/** "Hoje", "Ontem" ou "seg, 14 out". */
export function dayTitle(date: string, today: string = todayIsoDate()): string {
  if (date === today) return 'Hoje'
  const target = Date.parse(`${date}T12:00:00Z`)
  const reference = Date.parse(`${today}T12:00:00Z`)
  if (Math.round((reference - target) / 86_400_000) === 1) return 'Ontem'
  return formatWeekdayDay(date)
}

/**
 * Origem → destino de uma transferência interna, ex.: "Nubank → XP". A conta do próprio lançamento
 * vem de `accountNames`; a outra ponta é a conta pareada, o cofrinho ou uma conta fora do app.
 * Devolve `null` quando o lançamento não é transferência interna.
 */
export function transferRoute(
  transaction: Transaction,
  accountNames: ReadonlyMap<string, string>,
): string | null {
  const transfer = transaction.transfer
  if (!transfer) return null
  const own = accountNames.get(transaction.accountId) ?? 'Conta'
  const other =
    transfer.counterpartKind === 'ACCOUNT'
      ? ((transfer.counterpartAccountId && accountNames.get(transfer.counterpartAccountId)) ??
        'Outra conta')
      : transfer.counterpartKind === 'RESERVE'
        ? 'Cofrinho'
        : 'Outra conta'
  return transfer.direction === 'OUT' ? `${own} → ${other}` : `${other} → ${own}`
}

/** Pode ser movimento entre as contas do titular (chave "Conta nos gastos", Q2). */
export function canBeOwnTransfer(transaction: Transaction): boolean {
  return (
    transaction.type === 'TRANSFER' ||
    Boolean(transaction.counterpartTransactionId) ||
    transaction.matching?.kind === 'TRANSFER'
  )
}

/** "3 compras"; "N+ compras" quando ainda há páginas a carregar. */
export function invoiceCountLabel(count: number, partial: boolean): string {
  return partial ? `${count}+ compras` : count === 1 ? '1 compra' : `${count} compras`
}

/** "Fatura Nubank · vence 15/12": a parte que identifica a fatura, sem a contagem. */
export function invoiceGroupHeading(accountName: string, dueDate: string): string {
  const [, month, day] = dueDate.split('-')
  return `Fatura ${accountName} · vence ${day}/${month}`
}

/** "Fatura Nubank · vence 15/12 · 3 compras"; "N+" quando ainda há páginas a carregar. */
export function invoiceGroupTitle(
  accountName: string,
  dueDate: string,
  count: number,
  partial: boolean,
): string {
  return `${invoiceGroupHeading(accountName, dueDate)} · ${invoiceCountLabel(count, partial)}`
}
