import {
  accountsApi,
  cardsApi,
  transactionsApi,
  type Account,
  type InvoiceItem,
  type InvoiceItemCorrection,
  type InvoicePayment,
  type InvoicePaymentPair,
  type ProviderBill,
  type Transaction,
} from '@/lib/api/finance'
import { useEffect, useState } from 'react'

import { Link, useParams, useSearchParams } from 'react-router'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/lib/api/problem'
import { Alert } from '@/components/ui/alert'
import { invalidateInvoiceViews } from '@/lib/invalidation'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'

import {
  absoluteDecimal,
  formatDate,
  formatMoney,
  isPositiveDecimal,
  isZeroDecimal,
  negateDecimal,
  plural,
} from '@/lib/format'
import { InvoiceItemDialog } from '../components/InvoiceItemDialog'
import { InvoicePaymentDialog } from '../components/InvoicePaymentDialog'
import { InvoiceStatus } from '../components/InvoiceStatus'
import { ProviderReconciliationDialog } from '../components/ProviderReconciliationDialog'
import { queryKeys } from '@/lib/query-keys'

const PAYMENT_MODE_LABELS: Record<string, string> = {
  PIX: 'Pix',
  TED: 'TED',
  DOC: 'DOC',
  BANK_SLIP: 'Boleto',
  BOLETO: 'Boleto',
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT_CARD: 'Cartão de débito',
  ACCOUNT_DEBIT: 'Débito em conta',
}

const PAYMENT_VALUE_TYPE_LABELS: Record<string, string> = {
  PARTIAL_PAYMENT: 'Pagamento parcial',
  TOTAL_PAYMENT: 'Pagamento total',
  MINIMUM_PAYMENT: 'Pagamento mínimo',
  OTHER: 'Outro valor',
}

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

function paymentAccountLabel(
  payment: InvoicePayment,
  accounts: readonly Account[],
  cardAccountId: string,
): string {
  if (payment.source === 'IMPORTED' && payment.paymentAccountId === cardAccountId) {
    return 'Conta debitada não identificada'
  }
  const account = accounts.find((candidate) => candidate.id === payment.paymentAccountId)
  if (!account) {
    return payment.source === 'IMPORTED'
      ? 'Conta debitada não identificada'
      : 'Conta de origem não encontrada'
  }
  return account.alias ?? account.institutionName ?? 'Conta sem nome'
}

function paymentRowLabel(
  payment: InvoicePayment,
  accounts: readonly Account[],
  cardAccountId: string,
  currency: string,
): string {
  return `${payment.source === 'IMPORTED' ? 'Importado' : 'Manual'} · ${formatDate(payment.paidOn)} · ${formatMoney(payment.amount, currency)} · ${paymentAccountLabel(payment, accounts, cardAccountId)}`
}

/**
 * Referências que distinguem registros com o mesmo rótulo base (mesma conta, data e valor).
 *
 * O índice é estável para a lista carregada; o objetivo é o titular escolher a linha certa, não
 * fabricar uma identidade financeira nova.
 */
function paymentReferences(
  payments: readonly InvoicePayment[],
  accounts: readonly Account[],
  cardAccountId: string,
  currency: string,
): ReadonlyMap<string, string> {
  const groups = new Map<string, string[]>()
  for (const payment of payments) {
    const label = paymentRowLabel(payment, accounts, cardAccountId, currency)
    groups.set(label, [...(groups.get(label) ?? []), payment.id])
  }
  const references = new Map<string, string>()
  for (const ids of groups.values()) {
    if (ids.length < 2) continue
    ids.forEach((id, index) => references.set(id, `registro ${index + 1} de ${ids.length}`))
  }
  return references
}

function paymentLabel(
  id: string,
  payments: readonly InvoicePayment[],
  accounts: readonly Account[],
  cardAccountId: string,
  currency: string,
  references: ReadonlyMap<string, string> = new Map(),
): string {
  const payment = payments.find((candidate) => candidate.id === id)
  if (!payment) {
    return 'registro não encontrado'
  }
  const base = paymentRowLabel(payment, accounts, cardAccountId, currency)
  const reference = references.get(id)
  return reference ? `${base} · ${reference}` : base
}

/** Referência legível do par para diferenciar controles idênticos de registros iguais. */
function pairReference(pair: InvoicePaymentPair, references: ReadonlyMap<string, string>): string {
  const parts = [
    references.get(pair.manualPaymentId),
    references.get(pair.importedPaymentId),
  ].filter((value): value is string => Boolean(value))
  return parts.length > 0 ? ` · ${parts.join(' e ')}` : ''
}

const CORRECTION_FIELD_LABELS: Record<string, string> = {
  amount: 'Valor',
  description: 'Descrição',
  occurredOn: 'Data',
  kind: 'Tipo',
  reportingEffect: 'Efeito no total',
  installmentNumber: 'Número da parcela',
  totalInstallments: 'Total de parcelas',
}

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  REVERSED: 'Revertido',
}

export function InvoiceDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const highlightItemId = searchParams.get('itemId')
  const highlightPaymentId = searchParams.get('paymentId')
  const returnToParam = searchParams.get('returnTo')
  const returnTo = returnToParam?.startsWith('/budgets') ? returnToParam : undefined
  const queryClient = useQueryClient()
  const [itemDialog, setItemDialog] = useState<'new' | InvoiceItem | null>(null)
  const [paymentDialog, setPaymentDialog] = useState(false)
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null)
  const [historyItemId, setHistoryItemId] = useState<string | null>(null)

  const invoiceQuery = useQuery({
    queryKey: queryKeys.invoice(id),
    queryFn: () => cardsApi.invoice(id),
    enabled: Boolean(id),
  })
  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const cardAccountId = invoiceQuery.data?.cardAccountId
  const transactionsQuery = useQuery({
    queryKey: queryKeys.invoiceTransactions(cardAccountId),
    queryFn: () => transactionsApi.transactions({ limit: 200, accountId: cardAccountId ?? '' }),
    enabled: Boolean(cardAccountId),
  })
  // Contagem e total autoritativos do ciclo; a página de movimentos é apenas o recorte visível.
  const overviewQuery = useQuery({
    queryKey: queryKeys.cardOverview,
    queryFn: cardsApi.cardOverview,
    enabled: Boolean(cardAccountId),
  })

  useEffect(() => {
    const targetId = highlightItemId
      ? `invoice-item-${highlightItemId}`
      : highlightPaymentId
        ? `payment-row-${highlightPaymentId}`
        : null
    if (!targetId) return
    const target = document.getElementById(targetId)
    target?.scrollIntoView?.({ block: 'center' })
    target?.focus()
  }, [highlightItemId, highlightPaymentId, invoiceQuery.data])

  const remove = useMutation({
    mutationFn: (itemId: string) => cardsApi.deleteInvoiceItem(itemId),
    onSuccess: async () => {
      await invalidateInvoiceViews(queryClient, id)
    },
  })

  const decidePair = useMutation({
    mutationFn: ({
      pair,
      decision,
    }: {
      pair: InvoicePaymentPair
      decision: 'SAME_PAYMENT' | 'DISTINCT_PAYMENTS'
    }) =>
      cardsApi.decidePaymentPair(id, {
        manualPaymentId: pair.manualPaymentId,
        importedPaymentId: pair.importedPaymentId,
        decision,
      }),
    onSuccess: async () => {
      await invalidateInvoiceViews(queryClient, id)
    },
  })

  if (invoiceQuery.isLoading) {
    return (
      <p role="status" className="text-sm text-ink-muted">
        Carregando fatura…
      </p>
    )
  }

  if (!invoiceQuery.data) {
    const notFound =
      invoiceQuery.isError &&
      invoiceQuery.error instanceof ApiError &&
      invoiceQuery.error.status === 404
    return (
      <p
        role="alert"
        className="rounded-card border border-expense/30 bg-expense/5 p-4 text-sm text-ink"
      >
        {notFound
          ? 'Fatura não encontrada. Ela pode ter sido removida ou não pertence ao seu usuário.'
          : invoiceQuery.error instanceof ApiError
            ? invoiceQuery.error.message
            : 'Não foi possível carregar a fatura.'}{' '}
        {notFound ? (
          <Link
            to="/cards"
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Voltar aos cartões
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => void invoiceQuery.refetch()}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        )}
      </p>
    )
  }

  if (accountsQuery.isLoading) {
    return (
      <div className="space-y-3" role="status" aria-live="polite">
        <span className="sr-only">Carregando conta e moeda…</span>
        <Skeleton className="h-24 rounded-panel" />
        <Skeleton className="h-64 rounded-card" />
      </div>
    )
  }

  const invoice = invoiceQuery.data
  const items = invoice.items ?? []
  const payments = invoice.payments ?? []
  const paymentPairs = invoice.paymentPairs ?? []
  const accounts = accountsQuery.data?.items ?? []
  const transactionsById = new Map(
    (transactionsQuery.data?.items ?? []).map((transaction) => [transaction.id, transaction]),
  )
  const paid = invoice.status === 'PAID'
  const officialOnly = invoice.officialOnly === true
  const cardAccount = accounts.find((account) => account.id === invoice.cardAccountId)
  if (!cardAccount) {
    return (
      <Alert variant="danger" title="Moeda do cartão indisponível">
        {accountsQuery.error instanceof ApiError
          ? accountsQuery.error.message
          : 'Não foi possível identificar a moeda do cartão. Os valores e o pagamento ficam indisponíveis até a leitura da conta.'}{' '}
        <button
          type="button"
          onClick={() => void accountsQuery.refetch()}
          className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
        >
          Tentar novamente
        </button>
      </Alert>
    )
  }
  const currency = cardAccount.currency
  const paymentRefs = paymentReferences(payments, accounts, invoice.cardAccountId, currency)
  const billReadFailed = new Set(['PARTIAL', 'FAILED']).has(cardAccount.cardBillImportStatus ?? '')
  const billSyncUnavailable =
    billReadFailed ||
    new Set([
      'INCOMPLETE',
      'CREDENTIAL_FAILURE',
      'ACTION_REQUIRED',
      'AUTHORIZATION_EXPIRED',
      'ITEM_UNAVAILABLE',
    ]).has(cardAccount.connectionStatus ?? '')
  const billSyncFailed =
    billReadFailed ||
    new Set(['CREDENTIAL_FAILURE', 'AUTHORIZATION_EXPIRED', 'ITEM_UNAVAILABLE']).has(
      cardAccount.connectionStatus ?? '',
    )
  const possiblePairs = paymentPairs.filter((pair) => pair.status === 'POSSIBLE')
  const decidedPairs = paymentPairs.filter((pair) => pair.status !== 'POSSIBLE')
  const possiblePaymentIds = new Set(
    possiblePairs.flatMap((pair) => [pair.manualPaymentId, pair.importedPaymentId]),
  )
  const decidedPaymentStatus = new Map<string, string>()
  for (const pair of decidedPairs) {
    if (pair.invalidatedAt) continue
    decidedPaymentStatus.set(pair.manualPaymentId, pair.status)
    decidedPaymentStatus.set(pair.importedPaymentId, pair.status)
  }
  const pendingTransactions =
    invoice.status === 'OPEN'
      ? (transactionsQuery.data?.items ?? []).filter(
          (transaction) =>
            transaction.status === 'PENDING' &&
            transaction.type === 'DEBIT' &&
            transaction.postedOn >= invoice.cycleStart &&
            transaction.postedOn <= invoice.cycleEnd,
        )
      : []
  const cardOverview = overviewQuery.data?.items.find(
    (item) => item.accountId === invoice.cardAccountId,
  )
  const authoritativePending =
    invoice.status === 'OPEN' && cardOverview?.currentInvoice?.id === invoice.id
      ? { count: cardOverview.pendingPurchaseCount, total: cardOverview.pendingPurchaseTotal }
      : null
  const transactionsPartial = Boolean(transactionsQuery.data?.hasMore)
  const highlightMissing =
    (highlightItemId != null && !items.some((item) => item.id === highlightItemId)) ||
    (highlightPaymentId != null && !payments.some((payment) => payment.id === highlightPaymentId))

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <Link
        to={`/cards/${invoice.cardAccountId}/invoices`}
        className="inline-flex min-h-11 items-center text-sm font-medium text-action underline underline-offset-2"
      >
        ← Faturas do cartão
      </Link>

      <PageHeader
        overline="Fatura do cartão"
        title={paid ? 'Fatura paga' : 'Detalhe da fatura'}
        description={`Ciclo de ${formatDate(invoice.cycleStart)} a ${formatDate(invoice.cycleEnd)} · vencimento em ${formatDate(invoice.dueDate)}`}
        meta={
          cardAccount ? (
            <span className="text-body-sm text-ink-muted">
              {cardAccount.alias ?? cardAccount.institutionName ?? 'Cartão'}
            </span>
          ) : null
        }
      />

      {highlightMissing ? (
        <Alert variant="warning" title="Lançamento indisponível">
          <p>O item ou pagamento não pertence a esta fatura.</p>
          {returnTo ? (
            <Link
              to={returnTo}
              className="mt-2 inline-block text-action underline underline-offset-4"
            >
              Voltar à composição
            </Link>
          ) : null}
        </Alert>
      ) : null}

      {invoiceQuery.isError || accountsQuery.isError ? (
        <Alert variant="danger" title="Não foi possível atualizar">
          <p>Os dados anteriores continuam visíveis.</p>
          <button
            type="button"
            onClick={() => {
              if (invoiceQuery.isError) void invoiceQuery.refetch()
              if (accountsQuery.isError) void accountsQuery.refetch()
            }}
            className="mt-2 inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        </Alert>
      ) : null}

      {paymentNotice ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-card border border-income/30 bg-income/5 p-3 text-body-sm text-ink"
        >
          {paymentNotice}
        </p>
      ) : null}

      {officialOnly ? (
        <Alert variant="warning" title="Fatura do banco sem detalhamento local">
          <p>
            Fatura importada do banco em {formatDate(invoice.providerBill?.syncedOn)}. O total e o
            vencimento estão disponíveis; o detalhamento por compras não foi importado.
          </p>
        </Alert>
      ) : null}

      <InvoiceStatus
        invoice={invoice}
        creditBalance={cardAccount?.cardProfile?.creditBalance}
        currency={currency}
      />

      {invoice.providerBill ? (
        <>
          <ProviderReconciliation
            invoiceId={invoice.id}
            invoice={invoice}
            bill={invoice.providerBill}
            currency={currency}
          />
          {billSyncUnavailable ? (
            <section
              role="alert"
              className="space-y-2 rounded-card border border-warning/40 bg-warning/5 p-3 text-sm text-ink"
            >
              <p className="font-semibold">
                {billSyncFailed
                  ? 'Última consulta oficial falhou'
                  : 'Conexão indisponível para atualizar a fatura do banco'}
              </p>
              <p className="text-ink-muted">
                A fatura do banco importada em {formatDate(invoice.providerBill.syncedOn)} é a
                última informação conhecida. Total, Pago, Restante e histórico continuam
                disponíveis.
              </p>
              <button
                type="button"
                onClick={() => {
                  void invoiceQuery.refetch()
                  void accountsQuery.refetch()
                }}
                className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
              >
                Tentar novamente
              </button>
            </section>
          ) : null}
        </>
      ) : billSyncUnavailable ? (
        <section
          role="alert"
          className="space-y-2 rounded-card border border-warning/40 bg-warning/5 p-3 text-sm text-ink"
        >
          <p className="font-semibold">
            {billSyncFailed ? 'Última consulta oficial falhou' : 'Fatura do banco indisponível'}
          </p>
          <p className="text-ink-muted">
            Total, Pago e Restante continuam disponíveis. A fatura do banco será atualizada na
            próxima sincronização.
          </p>
          <button
            type="button"
            onClick={() => {
              void invoiceQuery.refetch()
              void accountsQuery.refetch()
            }}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        </section>
      ) : (
        <p className="rounded-card border border-line bg-surface-muted p-3 text-sm text-ink-muted">
          Fatura do banco ainda não informada para este ciclo.
        </p>
      )}

      {invoice.missingPurchases ? (
        <p className="rounded-card border border-warning/40 bg-warning/5 p-3 text-sm leading-relaxed text-ink">
          Pagamento sem compras locais. O histórico pode estar incompleto; concilie com o total da
          instituição.
        </p>
      ) : null}

      {paid ? (
        <p className="rounded-card border border-line bg-surface-muted p-3 text-sm text-ink-muted">
          Fatura paga é histórica: itens, valores e pagamentos não podem mais ser alterados.
        </p>
      ) : null}

      {remove.isError ? (
        <p
          role="alert"
          className="rounded-card border border-expense/30 bg-expense/5 p-3 text-sm text-ink"
        >
          {remove.error instanceof ApiError
            ? remove.error.message
            : 'Não foi possível remover o item.'}
        </p>
      ) : null}

      {invoice.status === 'OPEN' ? (
        <section
          aria-labelledby="invoice-pending-heading"
          className="space-y-2 rounded-card border border-warning/40 bg-warning/5 p-4"
        >
          <h2 id="invoice-pending-heading" className="text-sm font-semibold text-ink">
            Compras pendentes neste ciclo
          </h2>
          {authoritativePending ? (
            <p className="text-sm text-ink-muted">
              {plural(authoritativePending.count, 'compra pendente', 'compras pendentes')}
              {authoritativePending.total !== undefined
                ? ` · total ${formatMoney(authoritativePending.total, currency)}`
                : ''}
              .
            </p>
          ) : null}
          {transactionsQuery.isError ? (
            <Alert variant="warning" title="Pendências parcialmente disponíveis">
              <p>Não foi possível reler os movimentos deste cartão.</p>
              <button
                type="button"
                onClick={() => void transactionsQuery.refetch()}
                className="mt-2 inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
              >
                Tentar novamente
              </button>
            </Alert>
          ) : pendingTransactions.length === 0 ? (
            <p className="text-sm text-ink-muted">
              {authoritativePending === null
                ? transactionsQuery.isSuccess && !transactionsPartial
                  ? 'Nenhuma compra pendente neste ciclo.'
                  : 'Nenhuma compra pendente.'
                : authoritativePending.count === 0
                  ? 'Nenhuma compra pendente neste ciclo.'
                  : 'Nenhuma compra pendente neste ciclo. Consulte Transações.'}
            </p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {pendingTransactions.map((transaction) => (
                <li
                  key={transaction.id}
                  className="flex items-baseline justify-between gap-3 px-3 py-2 text-sm"
                >
                  <span className="min-w-0 truncate text-ink">
                    {formatDate(transaction.postedOn)} ·{' '}
                    {transaction.description ?? 'Sem descrição'}
                  </span>
                  <span className="numeric shrink-0 text-ink">
                    {formatMoney(transaction.amount, transaction.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">Itens da fatura</h2>
          {!paid && !officialOnly ? (
            <button
              type="button"
              onClick={() => setItemDialog('new')}
              className="inline-flex min-h-11 items-center justify-center rounded-card bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover"
            >
              Adicionar item
            </button>
          ) : null}
        </div>

        {items.length === 0 ? (
          <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">
            Nenhum item nesta fatura.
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
                  highlightItemId === item.id
                    ? 'bg-surface-muted ring-2 ring-inset ring-focus'
                    : '',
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
                  {!paid && !officialOnly && !item.transactionId ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setItemDialog(item)}
                        className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => remove.mutate(item.id)}
                        disabled={remove.isPending}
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

                {historyItemId === item.id ? <CorrectionsList itemId={item.id} /> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">Pagamentos</h2>
          {!paid && !officialOnly ? (
            <button
              type="button"
              onClick={() => setPaymentDialog(true)}
              className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted"
            >
              Registrar pagamento
            </button>
          ) : null}
        </div>
        {payments.length === 0 ? (
          <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">
            Nenhum pagamento registrado.
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {payments.map((payment) => (
              <li
                key={payment.id}
                id={`payment-row-${payment.id}`}
                tabIndex={-1}
                aria-current={highlightPaymentId === payment.id ? true : undefined}
                className={[
                  'flex items-start justify-between gap-2 p-4 text-sm outline-none',
                  highlightPaymentId === payment.id
                    ? 'bg-surface-muted ring-2 ring-inset ring-focus'
                    : '',
                ].join(' ')}
              >
                <span className="min-w-0 text-ink">
                  <span className="block">
                    {formatDate(payment.paidOn)} ·{' '}
                    {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status} ·{' '}
                    {payment.source === 'IMPORTED' ? 'Importado' : 'Manual'}
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    Conta debitada: {paymentAccountLabel(payment, accounts, invoice.cardAccountId)}
                  </span>
                  {paymentRefs.get(payment.id) ? (
                    <span className="mt-0.5 block text-xs text-ink-muted">
                      {paymentRefs.get(payment.id)}
                    </span>
                  ) : null}
                  {possiblePaymentIds.has(payment.id) ? (
                    <span className="mt-1 inline-flex rounded-pill border border-warning/40 bg-warning-soft px-2 py-0.5 text-xs text-ink">
                      Possível duplicidade
                    </span>
                  ) : null}
                  {decidedPaymentStatus.get(payment.id) === 'SAME_PAYMENT' ? (
                    <span className="mt-1 inline-flex rounded-pill border border-income/30 bg-income/5 px-2 py-0.5 text-xs text-ink">
                      Mesma liquidação confirmada
                    </span>
                  ) : null}
                  {decidedPaymentStatus.get(payment.id) === 'DISTINCT_PAYMENTS' ? (
                    <span className="mt-1 inline-flex rounded-pill border border-line bg-surface-muted px-2 py-0.5 text-xs text-ink">
                      Mantido separado
                    </span>
                  ) : null}
                </span>
                <span className="numeric shrink-0 font-medium text-ink">
                  {formatMoney(payment.amount, currency)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {possiblePairs.length > 0 ? (
          <section
            aria-labelledby="duplicate-payments-heading"
            className="space-y-3 rounded-card border border-warning/40 bg-warning/5 p-4"
          >
            <div>
              <h3 id="duplicate-payments-heading" className="text-sm font-semibold text-ink">
                Possível duplicidade
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Há um registro manual e um importado com o mesmo valor e data. A sinalização não
                altera os totais; confirme somente se os dois descrevem a mesma liquidação.
              </p>
            </div>
            <ul className="space-y-3">
              {possiblePairs.map((pair) => (
                <li
                  key={`${pair.manualPaymentId}-${pair.importedPaymentId}`}
                  className="rounded-control border border-line bg-surface p-3"
                >
                  <p className="text-sm font-medium text-ink">
                    {formatDate(pair.paidOn)} · {formatMoney(pair.amount, currency)}
                  </p>
                  <dl className="mt-2 grid gap-1 text-xs text-ink-muted sm:grid-cols-2">
                    <div>
                      <dt className="font-medium text-ink">Registro manual</dt>
                      <dd>
                        {paymentLabel(
                          pair.manualPaymentId,
                          payments,
                          accounts,
                          invoice.cardAccountId,
                          currency,
                          paymentRefs,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-ink">Registro importado</dt>
                      <dd>
                        {paymentLabel(
                          pair.importedPaymentId,
                          payments,
                          accounts,
                          invoice.cardAccountId,
                          currency,
                          paymentRefs,
                        )}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={decidePair.isPending}
                      aria-describedby={`payment-row-${pair.manualPaymentId} payment-row-${pair.importedPaymentId}`}
                      aria-label={`Confirmar mesmo pagamento${pairReference(pair, paymentRefs)}`}
                      onClick={() => decidePair.mutate({ pair, decision: 'SAME_PAYMENT' })}
                      className="inline-flex min-h-11 items-center justify-center rounded-card bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
                    >
                      Confirmar mesmo pagamento
                    </button>
                    <button
                      type="button"
                      disabled={decidePair.isPending}
                      aria-describedby={`payment-row-${pair.manualPaymentId} payment-row-${pair.importedPaymentId}`}
                      aria-label={`Manter separados${pairReference(pair, paymentRefs)}`}
                      onClick={() => decidePair.mutate({ pair, decision: 'DISTINCT_PAYMENTS' })}
                      className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-60"
                    >
                      Manter separados
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {decidePair.isError ? (
              <p role="alert" className="text-xs text-expense">
                {decidePair.error instanceof ApiError
                  ? decidePair.error.message
                  : 'Não foi possível registrar a decisão. O par permanece para revisão.'}
              </p>
            ) : null}
          </section>
        ) : null}

        {decidedPairs.length > 0 ? (
          <section aria-labelledby="decided-pairs-heading" className="space-y-2">
            <h3 id="decided-pairs-heading" className="text-sm font-semibold text-ink">
              Decisões sobre pagamentos
            </h3>
            <ul className="space-y-2">
              {decidedPairs.map((pair) => (
                <li
                  key={pair.id ?? `${pair.manualPaymentId}-${pair.importedPaymentId}`}
                  className="rounded-card border border-line bg-surface-muted p-3 text-xs text-ink-muted"
                >
                  {pair.status === 'SAME_PAYMENT'
                    ? 'Mesma liquidação confirmada'
                    : 'Pagamentos mantidos separados'}{' '}
                  · {formatDate(pair.paidOn)} · {formatMoney(pair.amount, currency)} · Manual:{' '}
                  {paymentLabel(
                    pair.manualPaymentId,
                    payments,
                    accounts,
                    invoice.cardAccountId,
                    currency,
                    paymentRefs,
                  )}{' '}
                  · Importado:{' '}
                  {paymentLabel(
                    pair.importedPaymentId,
                    payments,
                    accounts,
                    invoice.cardAccountId,
                    currency,
                    paymentRefs,
                  )}
                  {pair.invalidatedAt
                    ? ` · decisão invalidada em ${formatDate(pair.invalidatedAt)}; revise o par.`
                    : ''}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </section>

      {itemDialog ? (
        <InvoiceItemDialog
          invoiceId={invoice.id}
          cardAccountId={invoice.cardAccountId}
          item={itemDialog === 'new' ? undefined : itemDialog}
          currency={currency}
          onClose={() => setItemDialog(null)}
        />
      ) : null}

      {paymentDialog ? (
        <InvoicePaymentDialog
          invoiceId={invoice.id}
          outstanding={invoice.outstanding}
          currency={currency}
          context={`${cardAccount.alias ?? 'Cartão'} · ciclo ${formatDate(invoice.cycleStart)} a ${formatDate(invoice.cycleEnd)}`}
          onRecorded={(remaining, credit) =>
            setPaymentNotice(
              remaining
                ? `Pagamento registrado. Restante: ${formatMoney(remaining, currency)}.${
                    credit && isPositiveDecimal(credit)
                      ? ` Crédito: ${formatMoney(credit, currency)}.`
                      : ''
                  }`
                : 'Pagamento registrado. Consulte a fatura para o restante atualizado.',
            )
          }
          onClose={() => setPaymentDialog(false)}
        />
      ) : null}
    </div>
  )
}

function CorrectionsList({ itemId }: { readonly itemId: string }) {
  const query = useQuery({
    queryKey: queryKeys.invoiceItemCorrections(itemId),
    queryFn: () => cardsApi.invoiceItemCorrections(itemId),
  })
  if (query.isLoading) {
    return <p className="text-xs text-ink-muted">Carregando histórico…</p>
  }
  if (query.isError) {
    return <p className="text-xs text-expense">Não foi possível carregar o histórico.</p>
  }
  const corrections = (query.data ?? []) as InvoiceItemCorrection[]
  if (corrections.length === 0) {
    return <p className="text-xs text-ink-muted">Sem correções.</p>
  }
  return (
    <ol className="space-y-1 rounded-card border border-line bg-surface-muted p-2 text-xs">
      {corrections.map((correction) => (
        <li key={correction.id}>
          <span className="font-medium text-ink">
            {CORRECTION_FIELD_LABELS[correction.fieldName] ?? 'Campo'}
          </span>
          : {correction.oldValue ?? '—'} → {correction.newValue}
        </li>
      ))}
    </ol>
  )
}

type ItemEffect = 'INCREASE' | 'DECREASE' | 'NONE'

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

const ATTRIBUTION_LABELS: Record<string, string> = {
  SAME_CYCLE: 'Pagamento vinculado ao mesmo ciclo',
  NEXT_CYCLE: 'Pagamento vinculado ao ciclo seguinte',
  AMBIGUOUS: 'Vínculo ambíguo — revisão necessária',
  NONE: 'Nenhum pagamento oficial vinculado',
}

function attributionLabel(state: string | undefined): string {
  return state ? (ATTRIBUTION_LABELS[state] ?? state) : 'Vínculo não informado'
}

function ProviderReconciliation({
  invoiceId,
  invoice,
  bill,
  currency,
}: {
  readonly invoiceId: string
  readonly invoice: { readonly total: string; readonly paymentsTotal: string }
  readonly bill: ProviderBill
  readonly currency: string
}) {
  const [dialog, setDialog] = useState(false)
  if (bill.localDetailComplete === false) {
    return (
      <section
        aria-labelledby="provider-bill-heading"
        className="space-y-3 rounded-card border border-warning/40 bg-warning/5 p-4"
      >
        <div>
          <h2 id="provider-bill-heading" className="text-sm font-semibold text-ink">
            Detalhamento local incompleto
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Importada em {formatDate(bill.syncedOn)}. O total e o vencimento estão disponíveis, mas
            os itens por compra não foram importados.
          </p>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-3">
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Total oficial</dt>
            <dd className="numeric mt-1 font-semibold text-ink">
              {formatMoney(bill.total, bill.currency ?? currency)}
            </dd>
          </div>
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Importada em</dt>
            <dd className="mt-1 font-semibold text-ink">{formatDate(bill.syncedOn)}</dd>
          </div>
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Pagamento</dt>
            <dd className="mt-1 font-semibold text-ink">
              {attributionLabel(bill.attributionState)}
            </dd>
          </div>
        </dl>
        {bill.attributionState === 'AMBIGUOUS' ? (
          <Alert variant="warning" title="Revisão necessária">
            <p>
              Os pagamentos oficiais podem pertencer ao ciclo desta fatura ou ao seguinte. Nenhum
              pagamento foi aplicado automaticamente.
            </p>
          </Alert>
        ) : null}
        {bill.payments.length > 0 ? (
          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-ink-muted uppercase">
              Pagamentos informados pela instituição
            </h3>
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {bill.payments.map((payment, index) => (
                <li
                  key={`${payment.paidOn}-${payment.amount}-${index}`}
                  className="flex items-baseline justify-between gap-3 px-3 py-2 text-sm"
                >
                  <span className="text-ink">{formatDate(payment.paidOn)}</span>
                  <span className="numeric font-medium text-ink">
                    {formatMoney(payment.amount, payment.currency ?? currency)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    )
  }
  if (bill.comparable === false) {
    return (
      <section
        aria-labelledby="provider-bill-heading"
        className="space-y-3 rounded-card border border-warning/40 bg-warning/5 p-4"
      >
        <div>
          <h2 id="provider-bill-heading" className="text-sm font-semibold text-ink">
            Fatura do banco em {bill.currency ?? 'moeda não informada'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Esta fatura está em {currency}. A fatura do banco em outra moeda não entra na
            comparação.
          </p>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Total informado pela instituição</dt>
            <dd className="numeric mt-1 font-semibold text-ink">
              {formatMoney(bill.total, bill.currency ?? currency)}
            </dd>
          </div>
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Importada em</dt>
            <dd className="mt-1 font-semibold text-ink">{formatDate(bill.syncedOn)}</dd>
          </div>
        </dl>
      </section>
    )
  }
  const totalDifference = bill.totalDifference ?? '0.00'
  const paymentsDifference = bill.paymentsDifference ?? '0.00'
  const hasTotalDifference = !isZeroDecimal(totalDifference)
  const hasPaymentsDifference = !isZeroDecimal(paymentsDifference)
  const hasDifference = hasTotalDifference || hasPaymentsDifference
  const totalSide = totalDifference.startsWith('-')
    ? `Total da instituição ${formatMoney(absoluteDecimal(totalDifference), currency)} maior`
    : isPositiveDecimal(totalDifference)
      ? `Total do Delta ${formatMoney(totalDifference, currency)} maior`
      : null
  const paymentsSide = paymentsDifference.startsWith('-')
    ? `Pago pela instituição ${formatMoney(absoluteDecimal(paymentsDifference), currency)} maior`
    : isPositiveDecimal(paymentsDifference)
      ? `Pago registrado no Delta ${formatMoney(paymentsDifference, currency)} maior`
      : null
  const adjustment = negateDecimal(totalDifference)
  return (
    <section
      aria-labelledby="provider-bill-heading"
      className={
        hasDifference
          ? 'space-y-3 rounded-card border border-warning/40 bg-warning/5 p-4'
          : 'space-y-3 rounded-card border border-income/30 bg-income/5 p-4'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="provider-bill-heading" className="text-sm font-semibold text-ink">
            Fatura do banco
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Importada em {formatDate(bill.syncedOn)}. Comparar o total não altera o pagamento.
            Pagamento: {attributionLabel(bill.attributionState).toLowerCase()}.
          </p>
        </div>
        <span
          className={
            hasDifference
              ? 'rounded-card border border-warning/40 bg-surface px-2 py-1 text-xs font-semibold text-warning'
              : 'rounded-card border border-income/30 bg-surface px-2 py-1 text-xs font-semibold text-income'
          }
        >
          {hasDifference ? 'Divergente' : 'Conciliada'}
        </span>
      </div>

      <div className="overflow-hidden rounded-card border border-line bg-surface">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Comparação entre os valores do Delta e da instituição
          </caption>
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th scope="col" className="px-3 py-2 font-medium">
                Valor
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Delta
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Instituição
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Diferença
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            <tr>
              <th scope="row" className="px-3 py-2 text-left font-medium text-ink">
                Total
              </th>
              <td className="numeric px-3 py-2 text-right text-ink">
                {formatMoney(invoice.total, currency)}
              </td>
              <td className="numeric px-3 py-2 text-right text-ink">
                {formatMoney(bill.total, currency)}
              </td>
              <td className="numeric px-3 py-2 text-right text-ink">
                {formatMoney(bill.totalDifference, currency)}
              </td>
            </tr>
            <tr>
              <th scope="row" className="px-3 py-2 text-left font-medium text-ink">
                Pago
              </th>
              <td className="numeric px-3 py-2 text-right text-ink">
                {formatMoney(bill.localPayments, currency)}
              </td>
              <td className="numeric px-3 py-2 text-right text-ink">
                {formatMoney(bill.paymentsTotal, currency)}
              </td>
              <td className="numeric px-3 py-2 text-right text-ink">
                {formatMoney(bill.paymentsDifference, currency)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {totalSide ? <p className="text-sm font-medium text-ink">{totalSide}.</p> : null}
      {paymentsSide ? <p className="text-sm font-medium text-ink">{paymentsSide}.</p> : null}

      <dl className="grid gap-2 text-sm sm:grid-cols-3">
        <div className="rounded-card border border-line bg-surface px-3 py-2">
          <dt className="text-xs text-ink-muted">Pagamento mínimo</dt>
          <dd className="numeric mt-1 font-semibold text-ink">
            {formatMoney(bill.minimumPayment, currency)}
          </dd>
        </div>
        <div className="rounded-card border border-line bg-surface px-3 py-2">
          <dt className="text-xs text-ink-muted">Encargos do ciclo seguinte</dt>
          <dd className="numeric mt-1 font-semibold text-ink">
            {formatMoney(bill.financeCharges, currency)}
          </dd>
        </div>
        <div className="rounded-card border border-line bg-surface px-3 py-2">
          <dt className="text-xs text-ink-muted">Vencimento oficial</dt>
          <dd className="mt-1 font-semibold text-ink">{formatDate(bill.dueDate)}</dd>
        </div>
      </dl>

      {bill.attributionState === 'AMBIGUOUS' ? (
        <Alert variant="warning" title="Revisão de pagamento necessária">
          <p>
            Os pagamentos oficiais cobrem o ciclo atual e o seguinte. Revise a origem e a data do
            pagamento antes de ajustar.
          </p>
        </Alert>
      ) : bill.settled ? (
        <p className="text-xs leading-relaxed text-ink-muted">
          {bill.attributionState === 'NEXT_CYCLE'
            ? 'Fatura do banco paga pelos pagamentos do ciclo seguinte.'
            : 'Fatura do banco paga pelos pagamentos do mesmo ciclo.'}
        </p>
      ) : null}

      {bill.payments.length > 0 ? (
        <div>
          <h3 className="text-xs font-semibold tracking-[0.12em] text-ink-muted uppercase">
            Pagamentos vinculados pela instituição
          </h3>
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {bill.payments.map((payment, index) => (
              <li
                key={`${payment.paidOn}-${payment.amount}-${index}`}
                className="flex items-baseline justify-between gap-3 px-3 py-2 text-sm"
              >
                <span className="text-ink">
                  {formatDate(payment.paidOn)}
                  {payment.paymentMode
                    ? ` · ${PAYMENT_MODE_LABELS[payment.paymentMode] ?? 'Meio não informado'}`
                    : ''}
                  {payment.valueType
                    ? ` · ${PAYMENT_VALUE_TYPE_LABELS[payment.valueType] ?? 'Tipo não informado'}`
                    : ''}
                  {payment.currency && payment.currency !== currency
                    ? ` · ${payment.currency} · não somado ao ciclo`
                    : ''}
                </span>
                <span className="numeric font-medium text-ink">
                  {formatMoney(payment.amount, payment.currency ?? currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-xs text-ink-muted">Nenhum pagamento oficial vinculado a esta fatura.</p>
      )}

      {bill.ignoredPayments > 0 ? (
        <p className="text-xs text-ink-muted">
          {plural(bill.ignoredPayments, 'pagamento ignorado', 'pagamentos ignorados')} da fatura do
          banco: fora deste ciclo ou em outra moeda.
        </p>
      ) : null}

      {hasTotalDifference ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-3">
          <p className="max-w-xl text-xs leading-relaxed text-ink-muted">
            Cria um item de ajuste pela diferença. Não altera o status nem o pagamento da fatura.
          </p>
          <button
            type="button"
            onClick={() => setDialog(true)}
            className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
          >
            Conciliar fatura
          </button>
        </div>
      ) : null}

      {dialog ? (
        <ProviderReconciliationDialog
          invoiceId={invoiceId}
          adjustment={adjustment}
          currency={currency}
          onClose={() => setDialog(false)}
        />
      ) : null}
    </section>
  )
}
