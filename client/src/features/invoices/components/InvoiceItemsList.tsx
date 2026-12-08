import { transactionsApi, type InvoiceItem, type Transaction } from '@/lib/api/finance'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { ApiError } from '@/lib/api/problem'
import { formatDate, formatMoney } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

import { InvoiceCorrections } from './InvoiceCorrections'

const KIND_LABELS: Record<string, string> = {
  PURCHASE: 'Compra',
  INSTALLMENT: 'Parcela',
  INTEREST: 'Juros',
  FEE: 'Encargo',
  TAX: 'Tarifa',
  CREDIT: 'Crédito',
  REFUND: 'Estorno',
  MANUAL_ADJUSTMENT: 'Ajuste manual',
}

type ItemEffect = 'INCREASE' | 'DECREASE' | 'NONE'

function movementKindLabel(item: InvoiceItem, transaction: Transaction | undefined): string {
  if (transaction?.type === 'CHARGEBACK') {
    return 'Chargeback (contestação)'
  }
  if (transaction?.type === 'REFUND' || item.kind === 'REFUND') {
    return 'Estorno'
  }
  // Crédito manual não é automaticamente estorno: preserva o tipo decidido no domínio.
  return KIND_LABELS[item.kind] ?? item.kind
}

function originalPurchaseText(original: Transaction): string {
  return `Compra original: ${original.description ?? 'Sem descrição'} · ${formatDate(original.postedOn)}`
}

/**
 * Efeito do item no ciclo.
 *
 * O domínio grava `reportingEffect=NONE` nos espelhos de transação, porque eles não podem
 * duplicar o efeito já considerado pelo relatório. A fatura, porém, precisa mostrar a direção
 * real do item: compras aumentam e estornos/chargebacks/créditos reduzem.
 */
function itemEffect(item: InvoiceItem): ItemEffect {
  if (item.reportingEffect === 'EXPENSE_INCREASE') return 'INCREASE'
  if (item.reportingEffect === 'EXPENSE_DECREASE') return 'DECREASE'
  if (item.transactionId) {
    if (item.kind === 'REFUND' || item.kind === 'CREDIT') return 'DECREASE'
    if (item.kind === 'PURCHASE' || item.kind === 'INSTALLMENT') return 'INCREASE'
  }
  return 'NONE'
}

function itemDisplayAmount(item: InvoiceItem): string {
  if (itemEffect(item) !== 'DECREASE') return item.amount
  return item.amount.trim().startsWith('-') ? item.amount : `-${item.amount}`
}

function effectLabel(item: InvoiceItem): string {
  const effect = itemEffect(item)
  if (effect === 'INCREASE') return 'Aumenta a fatura'
  if (effect === 'DECREASE') return 'Reduz a fatura'
  return item.transactionId ? 'Compõe a fatura (espelho)' : 'Sem efeito no total'
}

/**
 * Resolve o movimento de origem de um estorno/chargeback mesmo fora da primeira página.
 *
 * O item comprova o efeito e o tipo conhecido; a consulta por ID só acrescenta o vínculo quando o
 * movimento não veio no recorte. Falha de leitura e vínculo ausente são apresentados de forma
 * distinta, sem apagar o que o item já demonstra.
 */
function ItemMovement({
  item,
  transactionsById,
}: {
  readonly item: InvoiceItem
  readonly transactionsById: ReadonlyMap<string, Transaction>
}) {
  const lookupSource =
    Boolean(item.transactionId) && (item.kind === 'REFUND' || item.kind === 'CREDIT')
  const cached = item.transactionId ? transactionsById.get(item.transactionId) : undefined
  const sourceQuery = useQuery({
    queryKey: queryKeys.transactionDetail(item.transactionId ?? ''),
    queryFn: () => transactionsApi.transaction(item.transactionId ?? ''),
    enabled: lookupSource && !cached,
    retry: false,
  })
  const transaction = cached ?? sourceQuery.data
  const sourceNotFound =
    sourceQuery.isError && sourceQuery.error instanceof ApiError && sourceQuery.error.status === 404
  const sourceFailed = sourceQuery.isError && !sourceNotFound

  return (
    <>
      <p className="mt-1 text-xs text-ink-muted">
        {movementKindLabel(item, transaction)} · {effectLabel(item)} · {formatDate(item.occurredOn)}
        {item.totalInstallments
          ? ` · parcela ${item.installmentNumber}/${item.totalInstallments}`
          : ''}
      </p>
      {transaction ? (
        <OriginalPurchase transaction={transaction} transactionsById={transactionsById} />
      ) : lookupSource && sourceQuery.isLoading ? (
        <p className="mt-1 text-xs text-ink-muted">Transação de origem: carregando vínculo…</p>
      ) : sourceNotFound ? (
        <p className="mt-1 text-xs text-ink-muted">Transação de origem: vínculo não disponível</p>
      ) : sourceFailed ? (
        <p className="mt-1 text-xs text-ink-muted">
          Transação de origem: não foi possível ler o vínculo; consulte em Transações
        </p>
      ) : null}
    </>
  )
}

/**
 * Resolve a compra original de um estorno/chargeback fora da primeira página de movimentos.
 *
 * Usa o vínculo comprovado da transação e consulta apenas o ID relacionado que ainda não está no
 * recorte. Vínculo ausente e falha de leitura são situações distintas.
 */
function OriginalPurchase({
  transaction,
  transactionsById,
}: {
  readonly transaction: Transaction | undefined
  readonly transactionsById: ReadonlyMap<string, Transaction>
}) {
  const relatedId = transaction?.relatedTransactionId
  const cached = relatedId ? transactionsById.get(relatedId) : undefined
  const query = useQuery({
    queryKey: queryKeys.transactionDetail(relatedId ?? ''),
    queryFn: () => transactionsApi.transaction(relatedId ?? ''),
    enabled: Boolean(relatedId) && !cached,
    retry: false,
  })

  if (!transaction || (transaction.type !== 'REFUND' && transaction.type !== 'CHARGEBACK')) {
    return null
  }
  if (!relatedId) {
    return <p className="mt-1 text-xs text-ink-muted">Compra original: vínculo não disponível</p>
  }
  if (cached) {
    return <p className="mt-1 text-xs text-ink-muted">{originalPurchaseText(cached)}</p>
  }
  if (query.isLoading) {
    return <p className="mt-1 text-xs text-ink-muted">Carregando compra original…</p>
  }
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404
    return (
      <p className="mt-1 text-xs text-ink-muted">
        {notFound
          ? 'Compra original: vínculo não disponível'
          : 'Compra original: não foi possível ler o vínculo; consulte em Transações'}
      </p>
    )
  }
  if (!query.data) {
    return <p className="mt-1 text-xs text-ink-muted">Compra original: vínculo não disponível</p>
  }
  return <p className="mt-1 text-xs text-ink-muted">{originalPurchaseText(query.data)}</p>
}

/**
 * Itens da fatura com sinal, parcelas, data original, destaques e ações permitidas.
 *
 * O espelho de uma transação real usa o vínculo quando disponível; itens manuais ou sem transação
 * carregada preservam a linha própria e suas ações.
 */
export function InvoiceItemsList({
  items,
  transactionsById,
  currency,
  highlightItemId,
  paid,
  officialOnly,
  managedByProvider = false,
  onAdd,
  onEdit,
  onRemove,
  removePending = false,
  removeError,
}: {
  readonly items: readonly InvoiceItem[]
  readonly transactionsById: ReadonlyMap<string, Transaction>
  readonly currency: string
  readonly highlightItemId: string | null
  readonly paid: boolean
  readonly officialOnly: boolean
  /** Fatura informada pelo banco: itens vêm da importação, sem inclusão, edição ou remoção. */
  readonly managedByProvider?: boolean
  readonly onAdd: () => void
  readonly onEdit: (item: InvoiceItem) => void
  readonly onRemove: (item: InvoiceItem) => void
  readonly removePending?: boolean
  readonly removeError?: unknown
}) {
  const [historyItemId, setHistoryItemId] = useState<string | null>(null)

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">Itens da fatura</h2>
        {!paid && !officialOnly && !managedByProvider ? (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex min-h-11 items-center justify-center rounded-card bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover"
          >
            Adicionar item
          </button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">
          {officialOnly
            ? 'O detalhamento por compras não foi importado para esta fatura.'
            : 'Nenhum item nesta fatura.'}
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          {items.map((item) => (
            <li
              key={item.id}
              id={`invoice-item-${item.id}`}
              tabIndex={-1}
              aria-current={highlightItemId === item.id ? true : undefined}
              className={[
                'space-y-2 p-4 outline-none',
                highlightItemId === item.id ? 'bg-surface-muted ring-2 ring-inset ring-focus' : '',
              ].join(' ')}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {item.description ?? 'Sem descrição'}
                  </p>
                  <ItemMovement item={item} transactionsById={transactionsById} />
                  <div className="mt-1 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-card border border-line bg-surface-muted px-2 py-0.5 text-ink">
                      {item.source === 'IMPORTED' ? 'Importado' : 'Manual'}
                    </span>
                    {item.transactionId ? (
                      <span className="rounded-card border border-line bg-surface-muted px-2 py-0.5 text-ink">
                        Vinculado a uma transação
                      </span>
                    ) : null}
                  </div>
                </div>
                <p
                  className={[
                    'numeric shrink-0 text-body-sm font-semibold',
                    itemEffect(item) === 'DECREASE'
                      ? 'text-income'
                      : itemEffect(item) === 'INCREASE'
                        ? 'text-expense'
                        : 'text-ink',
                  ].join(' ')}
                >
                  {formatMoney(itemDisplayAmount(item), currency)}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {!paid && !officialOnly && !managedByProvider && !item.transactionId ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(item)}
                      disabled={removePending}
                      className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-60"
                    >
                      Remover
                    </button>
                  </>
                ) : null}
                {(item.correctionCount ?? 0) > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setHistoryItemId((current) => (current === item.id ? null : item.id))
                    }
                    className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted"
                  >
                    Histórico ({item.correctionCount ?? 0})
                  </button>
                ) : null}
              </div>

              {historyItemId === item.id ? <InvoiceCorrections itemId={item.id} /> : null}
            </li>
          ))}
        </ul>
      )}

      {removeError ? (
        <p
          role="alert"
          className="rounded-card border border-expense/30 bg-expense/5 p-3 text-sm text-ink"
        >
          {removeError instanceof ApiError
            ? removeError.message
            : 'Não foi possível remover o item.'}
        </p>
      ) : null}
    </section>
  )
}
