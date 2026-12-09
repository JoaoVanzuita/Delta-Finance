import {
  accountsApi,
  cardsApi,
  transactionsApi,
  type InvoiceItem,
  type InvoicePaymentPair,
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
import { formatDate, formatMoney, isPositiveDecimal, plural } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

import { InvoiceItemDialog } from '../components/InvoiceItemDialog'
import { InvoiceItemsList } from '../components/InvoiceItemsList'
import { InvoicePaymentDialog } from '../components/InvoicePaymentDialog'
import { InvoicePaymentsList } from '../components/InvoicePaymentsList'
import { InvoiceProviderComparison } from '../components/InvoiceProviderComparison'
import { InvoiceSummary } from '../components/InvoiceSummary'

/**
 * Detalhe de uma fatura por ID.
 *
 * A rota é um adaptador para a página mensal do cartão; este componente permanece como a leitura
 * autorizada por ID e compartilha resumo, itens, pagamentos e comparação oficial com a F12.
 */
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
  // Fatura informada pelo banco: total, itens e pagamentos vêm da importação.
  const managedByProvider = invoice.totalSource === 'PROVIDER_BILL'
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
        to={`/cards/${invoice.cardAccountId}?month=${invoice.dueDate.slice(0, 7)}&invoiceId=${invoice.id}`}
        className="inline-flex min-h-11 items-center text-sm font-medium text-action underline underline-offset-2"
      >
        ← Fatura do cartão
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

      <InvoiceSummary
        invoice={invoice}
        creditBalance={cardAccount?.cardProfile?.creditBalance}
        currency={currency}
      />

      {invoice.providerBill ? (
        <>
          <InvoiceProviderComparison bill={invoice.providerBill} currency={currency} />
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
                ? ` · total ${formatMoney(authoritativePending.total, currency)}, já incluído na fatura`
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
              {pendingTransactions.map((transaction: Transaction) => (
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

      <InvoiceItemsList
        items={items}
        transactionsById={transactionsById}
        currency={currency}
        highlightItemId={highlightItemId}
        paid={paid}
        officialOnly={officialOnly}
        managedByProvider={managedByProvider}
        onAdd={() => setItemDialog('new')}
        onEdit={(item) => setItemDialog(item)}
        onRemove={(item) => remove.mutate(item.id)}
        removePending={remove.isPending}
        removeError={remove.error}
      />

      <InvoicePaymentsList
        cardAccountId={invoice.cardAccountId}
        payments={payments}
        paymentPairs={paymentPairs}
        accounts={accounts}
        currency={currency}
        highlightPaymentId={highlightPaymentId}
        paid={paid}
        officialOnly={officialOnly}
        managedByProvider={managedByProvider}
        onRegister={() => setPaymentDialog(true)}
        onDecidePair={(pair, decision) => decidePair.mutate({ pair, decision })}
        decidePending={decidePair.isPending}
        decideError={decidePair.error}
      />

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
