import {
  accountsApi,
  cardsApi,
  transactionsApi,
  type Invoice,
  type InvoiceItem,
  type InvoicePaymentPair,
  type Transaction,
} from '@/lib/api/finance'
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Settings2, ShoppingCart, Wallet } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { Drawer } from '@/components/ui/drawer'
import { MonthStepper } from '@/components/ui/month-stepper'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { DisplayNameEditor } from '@/components/DisplayNameEditor'
import { ApiError, INVOICE_MONTH_NOT_FOUND, nearestInvoiceOf } from '@/lib/api/problem'
import { cn } from '@/lib/cn'
import { formatDate, formatDateTime, formatMoney, isPositiveDecimal, plural } from '@/lib/format'
import { invalidateCardViews, invalidateInvoiceViews } from '@/lib/invalidation'
import { CARD_STATUS_LABELS } from '@/lib/labels'
import { useMonthParam } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'

import { CardCycleSettings } from '@/features/invoices/components/CardCycleSettings'
import { InstallmentsSection } from '@/features/invoices/components/InstallmentsSection'
import { InvoiceItemDialog } from '@/features/invoices/components/InvoiceItemDialog'
import { InvoiceItemsList } from '@/features/invoices/components/InvoiceItemsList'
import { InvoicePaymentDialog } from '@/features/invoices/components/InvoicePaymentDialog'
import { InvoicePaymentsList } from '@/features/invoices/components/InvoicePaymentsList'
import { InvoiceProviderComparison } from '@/features/invoices/components/InvoiceProviderComparison'
import { InvoiceSummary } from '@/features/invoices/components/InvoiceSummary'
import { creditLimitSourceLabel, cycleSourceLabel, usedAmountSourceLabel } from '../sourceLabels'

function isCreditTransaction(transaction: Transaction): boolean {
  return (
    transaction.type === 'CREDIT' ||
    transaction.type === 'REFUND' ||
    transaction.type === 'CHARGEBACK'
  )
}

/**
 * Cartão e fatura em uma página.
 *
 * O mês da URL é o do vencimento. A consulta mensal é a única fonte para escolher o ciclo; nenhuma
 * lista de faturas é usada para localizar o mês. Trocar o mês limpa invoiceId e destaques, e a
 * página nunca reutiliza dados de um ciclo anterior enquanto o novo carrega.
 */
export function CardDetailPage() {
  const { accountId = '' } = useParams<{ accountId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { month, setMonth } = useMonthParam('monthly')
  const invoiceId = searchParams.get('invoiceId') ?? undefined
  const highlightItemId = searchParams.get('itemId')
  const highlightPaymentId = searchParams.get('paymentId')
  const returnToParam = searchParams.get('returnTo')
  const returnTo = returnToParam?.startsWith('/budgets') ? returnToParam : undefined
  const legacyTab = searchParams.get('tab')
  const settingsOpen = legacyTab === 'settings'
  const showTransactions = legacyTab === 'transactions'
  const [pendingOpen, setPendingOpen] = useState(false)
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [itemDialog, setItemDialog] = useState<'new' | InvoiceItem | null>(null)

  const accountQuery = useQuery({
    queryKey: queryKeys.account(accountId),
    queryFn: () => accountsApi.account(accountId),
    enabled: Boolean(accountId),
  })
  const overviewQuery = useQuery({
    queryKey: queryKeys.cardOverview,
    queryFn: cardsApi.cardOverview,
  })
  const monthQuery = useQuery({
    queryKey: queryKeys.cardMonthInvoice(accountId, month, invoiceId),
    queryFn: () => cardsApi.monthInvoice(accountId, month, invoiceId),
    enabled: Boolean(accountId),
    retry: false,
  })
  const accountsQuery = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: accountsApi.accounts,
    enabled: Boolean(accountId),
  })
  const pendingQuery = useQuery({
    queryKey: queryKeys.transactionFilters({ accountId, scope: 'card-unallocated' }),
    queryFn: () => transactionsApi.transactions({ limit: 100, accountId }),
    enabled:
      Boolean(accountId) && (pendingOpen || showTransactions || monthQuery.data?.status === 'OPEN'),
  })

  const account = accountQuery.data
  const card = overviewQuery.data?.items.find((item) => item.accountId === accountId)
  const currency = account?.currency ?? 'BRL'
  const monthEmpty =
    monthQuery.error instanceof ApiError && monthQuery.error.code === INVOICE_MONTH_NOT_FOUND
  const nearest =
    monthQuery.error instanceof ApiError ? nearestInvoiceOf(monthQuery.error) : undefined
  const detail = monthQuery.data
  const accounts = accountsQuery.data?.items ?? []

  useEffect(() => {
    const targetId = highlightItemId
      ? `invoice-item-${highlightItemId}`
      : highlightPaymentId
        ? `payment-row-${highlightPaymentId}`
        : null
    if (!targetId || !detail) return
    const target = document.getElementById(targetId)
    target?.scrollIntoView?.({ block: 'center' })
    target?.focus()
  }, [highlightItemId, highlightPaymentId, detail])

  const decidePair = useMutation({
    mutationFn: ({
      pair,
      decision,
    }: {
      pair: InvoicePaymentPair
      decision: 'SAME_PAYMENT' | 'DISTINCT_PAYMENTS'
    }) =>
      cardsApi.decidePaymentPair(detail?.id ?? '', {
        manualPaymentId: pair.manualPaymentId,
        importedPaymentId: pair.importedPaymentId,
        decision,
      }),
    onSuccess: async () => {
      await invalidateInvoiceViews(queryClient, detail?.id)
    },
  })

  const remove = useMutation({
    mutationFn: (itemId: string) => cardsApi.deleteInvoiceItem(itemId),
    onSuccess: async () => {
      await invalidateInvoiceViews(queryClient, detail?.id)
    },
  })

  async function renameCard(displayName: string) {
    if (!account) return
    const updated = await accountsApi.renameAccount(account.id, displayName)
    queryClient.setQueryData(queryKeys.account(account.id), updated)
    await invalidateCardViews(queryClient)
    return updated
  }

  async function resetCardName() {
    if (!account) return
    const updated = await accountsApi.resetAccountName(account.id)
    queryClient.setQueryData(queryKeys.account(account.id), updated)
    await invalidateCardViews(queryClient)
    return updated
  }

  /** Trocar o mês limpa a identidade do ciclo e os destaques de favorito. */
  function selectMonth(next: string) {
    setMonth(next, ['invoiceId', 'itemId', 'paymentId', 'returnTo', 'tab'])
  }

  function selectCycle(id: string) {
    const params = new URLSearchParams(searchParams)
    params.set('invoiceId', id)
    params.delete('itemId')
    params.delete('paymentId')
    setSearchParams(params)
  }

  function openNearest() {
    if (!nearest) return
    const params = new URLSearchParams(searchParams)
    params.set('month', nearest.dueDate.slice(0, 7))
    params.set('invoiceId', nearest.id)
    params.delete('itemId')
    params.delete('paymentId')
    params.delete('tab')
    setSearchParams(params)
  }

  function setSettings(open: boolean) {
    const params = new URLSearchParams(searchParams)
    if (open) params.set('tab', 'settings')
    else params.delete('tab')
    setSearchParams(params, { replace: true })
  }

  if (accountQuery.isLoading || overviewQuery.isLoading) {
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <span className="sr-only">Carregando cartão…</span>
        <Skeleton className="h-24 max-w-2xl rounded-panel" />
        <Skeleton className="h-64 rounded-card" />
      </div>
    )
  }

  if (!account || !card) {
    const transient = [accountQuery, overviewQuery].some(
      (query) => query.isError && !(query.error instanceof ApiError && query.error.status === 404),
    )
    return (
      <Alert
        variant="danger"
        title={transient ? 'Não foi possível carregar o cartão' : 'Cartão não encontrado'}
      >
        {accountQuery.error instanceof ApiError
          ? accountQuery.error.message
          : 'Não foi possível carregar o cartão.'}{' '}
        {transient ? (
          <button
            type="button"
            onClick={() => {
              if (accountQuery.isError) void accountQuery.refetch()
              if (overviewQuery.isError) void overviewQuery.refetch()
            }}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        ) : (
          <Link
            to="/cards"
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Voltar para cartões
          </Link>
        )}
      </Alert>
    )
  }

  const profile = account.cardProfile
  const sameMonth = detail?.sameMonthInvoices ?? []
  const items = detail?.items ?? []
  const payments = detail?.payments ?? []
  const paymentPairs = detail?.paymentPairs ?? []
  const paid = detail?.status === 'PAID'
  const officialOnly = detail?.officialOnly === true
  const canPay =
    Boolean(detail) &&
    !paid &&
    !officialOnly &&
    isPositiveDecimal(String(detail?.outstanding ?? '0')) &&
    !monthQuery.isFetching
  const highlightMissing =
    detail != null &&
    ((highlightItemId != null && !items.some((item) => item.id === highlightItemId)) ||
      (highlightPaymentId != null &&
        !payments.some((payment) => payment.id === highlightPaymentId)))
  const pendingTransactions =
    detail?.status === 'OPEN'
      ? (pendingQuery.data?.items ?? []).filter(
          (transaction) =>
            transaction.status === 'PENDING' &&
            transaction.type === 'DEBIT' &&
            transaction.postedOn >= detail.cycleStart &&
            transaction.postedOn <= detail.cycleEnd,
        )
      : []
  const unallocatedTransactions = pendingQuery.data?.items ?? []
  const unallocatedPurchases = unallocatedTransactions.filter(
    (transaction) => !transaction.invoiceId && !isCreditTransaction(transaction),
  )
  const unallocatedCredits = unallocatedTransactions.filter(
    (transaction) => !transaction.invoiceId && isCreditTransaction(transaction),
  )
  const providerBill = detail?.providerBill
  // O overview de contas carrega a qualidade de importação; a conta isolada pode não trazê-la.
  const syncAccount = accounts.find((item) => item.id === accountId) ?? account
  const billReadFailed = new Set(['PARTIAL', 'FAILED']).has(syncAccount.cardBillImportStatus ?? '')
  const billSyncUnavailable =
    billReadFailed ||
    new Set([
      'INCOMPLETE',
      'CREDENTIAL_FAILURE',
      'ACTION_REQUIRED',
      'AUTHORIZATION_EXPIRED',
      'ITEM_UNAVAILABLE',
    ]).has(syncAccount.connectionStatus ?? '')
  const billSyncFailed =
    billReadFailed ||
    new Set(['CREDENTIAL_FAILURE', 'AUTHORIZATION_EXPIRED', 'ITEM_UNAVAILABLE']).has(
      syncAccount.connectionStatus ?? '',
    )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/cards"
          className="inline-flex min-h-11 items-center text-body-sm font-medium text-action underline underline-offset-4 hover:text-action-hover"
        >
          ← Cartões
        </Link>
        {returnTo ? (
          <Link
            to={returnTo}
            className="inline-flex min-h-11 items-center text-body-sm font-medium text-action underline underline-offset-4 hover:text-action-hover"
          >
            ← Voltar à composição
          </Link>
        ) : null}
      </div>

      <PageHeader
        overline="Cartão de crédito"
        title={account.alias ?? card.alias ?? 'Cartão'}
        description={[
          account.institutionName ?? card.institutionName ?? 'Instituição não informada',
          profile?.brand,
          profile?.level,
          profile?.last4 ? `•••• ${profile.last4}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        meta={
          <>
            <Badge variant={account.status === 'ACTIVE' ? 'income' : 'warning'}>
              {CARD_STATUS_LABELS[account.status ?? card.status] ?? '—'}
            </Badge>
            <Badge variant="warning">{currency}</Badge>
            {account.nameCustomized && account.providerName ? (
              <span className="text-caption text-ink-muted">
                Nome original: {account.providerName}
              </span>
            ) : null}
          </>
        }
        actions={
          <>
            <Link
              to={`/transactions?accountId=${encodeURIComponent(accountId)}`}
              className={cn(buttonVariants({ variant: 'secondary' }))}
            >
              <Wallet aria-hidden="true" className="size-4" />
              Transações
            </Link>
            <button
              type="button"
              onClick={() => setSettings(true)}
              aria-label="Ajustes do cartão"
              className={cn(buttonVariants({ variant: 'secondary' }))}
            >
              <Settings2 aria-hidden="true" className="size-4" />
              Ajustes
            </button>
          </>
        }
      />

      <dl aria-label="Resumo do cartão" className="grid gap-3 sm:grid-cols-2">
        <Metric
          label="Limite total"
          value={
            card.creditLimit == null ? 'Não informado' : formatMoney(card.creditLimit, currency)
          }
          hint={creditLimitSourceLabel(card.creditLimitSource) ?? undefined}
        />
        <Metric
          label={`Utilizado${card.usedAmountEstimated ? ' (estimativa)' : ''}`}
          value={formatMoney(card.usedAmount, currency)}
          hint={
            card.usedAmountEstimated
              ? 'Estimado pela dívida do cartão; faltam limite total e disponível oficiais.'
              : (usedAmountSourceLabel(card.usedAmountEstimated, card.creditLimitSource) ??
                undefined)
          }
        />
        <Metric
          label="Limite disponível"
          value={
            card.availableCreditLimit == null
              ? 'Não informado'
              : formatMoney(card.availableCreditLimit, currency)
          }
        />
        <Metric
          label="Saldo devedor"
          value={formatMoney(card.outstanding, currency)}
          hint={`${formatMoney(card.invoicedOutstanding, currency)} faturado · ${formatMoney(card.providerDifference, currency)} de diferença da instituição`}
        />
      </dl>
      <details className="text-caption text-ink-muted">
        <summary className="cursor-pointer font-medium text-ink">De onde vêm estes números</summary>
        <p className="mt-1">
          {[
            usedAmountSourceLabel(card.usedAmountEstimated, card.creditLimitSource),
            creditLimitSourceLabel(card.creditLimitSource),
            cycleSourceLabel(card.cycleSource),
          ]
            .filter(Boolean)
            .join(' · ') || 'Origem não informada'}
          {card.lastSyncAt ? ` · última leitura ${formatDateTime(card.lastSyncAt)}` : ''}.
        </p>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthStepper month={month} onChange={selectMonth} />
        <p className="text-caption text-ink-muted">Mês de vencimento da fatura</p>
      </div>

      {paymentNotice ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-card border border-income/30 bg-income/5 p-3 text-body-sm text-ink"
        >
          {paymentNotice}
        </p>
      ) : null}

      {monthQuery.isError && !monthEmpty ? (
        <Alert variant="danger" title="Não foi possível carregar a fatura deste mês">
          {monthQuery.error instanceof ApiError
            ? monthQuery.error.message
            : 'Tente novamente em instantes.'}{' '}
          <button
            type="button"
            onClick={() => void monthQuery.refetch()}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        </Alert>
      ) : null}

      {monthQuery.isLoading || (monthQuery.isFetching && !detail) ? (
        <div className="space-y-3" role="status" aria-live="polite">
          <span className="sr-only">Carregando fatura do mês…</span>
          <Skeleton className="h-40 rounded-card" />
          <Skeleton className="h-48 rounded-card" />
        </div>
      ) : null}

      {monthEmpty ? (
        <Card className="space-y-3 p-5">
          <h2 className="text-section-title font-semibold text-ink">Sem fatura neste mês</h2>
          <p className="text-body-sm text-ink-muted">
            {nearest
              ? 'Há uma fatura disponível em outro mês deste cartão. A página só troca o mês quando você escolher.'
              : 'Este cartão ainda não tem faturas. Você pode continuar consultando outros meses.'}
          </p>
          {nearest ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-body-sm text-ink">
                Fatura mais próxima: <strong>{formatDate(nearest.dueDate)}</strong>
              </p>
              <button
                type="button"
                onClick={openNearest}
                className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
              >
                Abrir fatura de {nearest.dueDate.slice(0, 7)}
              </button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {detail ? (
        <>
          {sameMonth.length > 1 ? (
            <section aria-label="Ciclos que vencem neste mês" className="space-y-2">
              <h2 className="text-body-sm font-semibold text-ink">
                {plural(sameMonth.length, 'ciclo vence', 'ciclos vencem')} neste mês
              </h2>
              <div className="flex flex-wrap gap-2">
                {sameMonth.map((reference) => {
                  const selected = reference.id === detail.id
                  return (
                    <button
                      key={reference.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectCycle(reference.id)}
                      className={cn(
                        buttonVariants({ variant: selected ? 'primary' : 'secondary', size: 'sm' }),
                      )}
                    >
                      Vence {formatDate(reference.dueDate)} · ciclo de{' '}
                      {formatDate(reference.cycleStart)}
                    </button>
                  )
                })}
              </div>
            </section>
          ) : null}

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

          {officialOnly ? (
            <Alert variant="warning" title="Fatura do banco sem detalhamento local">
              <p>
                Fatura importada do banco em {formatDate(providerBill?.syncedOn)}. O total e o
                vencimento estão disponíveis; o detalhamento por compras não foi importado.
              </p>
            </Alert>
          ) : null}

          <InvoiceSummary
            invoice={detail}
            creditBalance={profile?.creditBalance}
            currency={currency}
            purchasesTotal={detail.purchasesTotal}
          />

          {detail.missingPurchases ? (
            <Alert variant="warning" title="Histórico do ciclo incompleto">
              Há pagamento registrado sem compras locais no ciclo. Concilie com o total da
              instituição ou registre um ajuste explícito.
            </Alert>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {canPay ? (
              <button
                type="button"
                onClick={() => setPaymentOpen(true)}
                className={cn(buttonVariants({ variant: 'primary' }))}
              >
                Registrar pagamento
              </button>
            ) : null}
            {paid ? (
              <p className="text-body-sm text-ink-muted">
                Fatura paga é histórica: itens, valores e pagamentos não podem mais ser alterados.
              </p>
            ) : null}
          </div>

          {providerBill ? (
            <>
              <InvoiceProviderComparison
                invoiceId={detail.id}
                invoice={detail}
                bill={providerBill}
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
                    A fatura do banco importada em {formatDate(providerBill.syncedOn)} é a última
                    informação conhecida. Total, Pago, Restante e histórico continuam disponíveis.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void accountQuery.refetch()
                      void accountsQuery.refetch()
                      void monthQuery.refetch()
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
                  void accountQuery.refetch()
                  void accountsQuery.refetch()
                  void monthQuery.refetch()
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

          {detail.status === 'OPEN' ? (
            <section
              aria-labelledby="invoice-pending-heading"
              className="space-y-2 rounded-card border border-warning/40 bg-warning/5 p-4"
            >
              <h2 id="invoice-pending-heading" className="text-sm font-semibold text-ink">
                Compras pendentes neste ciclo
              </h2>
              {pendingQuery.isError ? (
                <Alert variant="warning" title="Pendências parcialmente disponíveis">
                  <p>Não foi possível reler os movimentos deste cartão.</p>
                  <button
                    type="button"
                    onClick={() => void pendingQuery.refetch()}
                    className="mt-2 inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
                  >
                    Tentar novamente
                  </button>
                </Alert>
              ) : pendingTransactions.length === 0 ? (
                <p className="text-sm text-ink-muted">Nenhuma compra pendente neste ciclo.</p>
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

          <InvoiceItemsList
            items={items}
            transactionsById={new Map()}
            currency={currency}
            highlightItemId={highlightItemId}
            paid={paid}
            officialOnly={officialOnly}
            onAdd={() => setItemDialog('new')}
            onEdit={(item) => setItemDialog(item)}
            onRemove={(item) => remove.mutate(item.id)}
            removePending={remove.isPending}
            removeError={remove.error}
          />

          <InvoicePaymentsList
            cardAccountId={detail.cardAccountId}
            payments={payments}
            paymentPairs={paymentPairs}
            accounts={accounts}
            currency={currency}
            highlightPaymentId={highlightPaymentId}
            paid={paid}
            officialOnly={officialOnly}
            canRegister={false}
            onRegister={() => setPaymentOpen(true)}
            onDecidePair={(pair, decision) => decidePair.mutate({ pair, decision })}
            decidePending={decidePair.isPending}
            decideError={decidePair.error}
          />

          <section className="space-y-2 rounded-card border border-line bg-surface p-4">
            <button
              type="button"
              onClick={() => setPendingOpen((current) => !current)}
              aria-expanded={pendingOpen}
              className="flex w-full min-h-11 items-center justify-between gap-2 text-left"
            >
              <span className="flex items-center gap-2 text-body-sm font-semibold text-ink">
                <ShoppingCart aria-hidden="true" className="size-4 text-ink-muted" />
                Compras ainda sem fatura
              </span>
              <Badge variant="neutral">
                {card.unallocatedPurchaseCount ?? card.unallocatedCount ?? 0}
              </Badge>
            </button>
            {pendingOpen ? (
              <div className="space-y-3 pt-2">
                {pendingQuery.isLoading ? (
                  <p role="status" className="text-caption text-ink-muted">
                    Carregando movimentos…
                  </p>
                ) : pendingQuery.isError ? (
                  <Alert variant="danger" title="Compras sem fatura indisponíveis">
                    <button
                      type="button"
                      onClick={() => void pendingQuery.refetch()}
                      className="mt-2 inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
                    >
                      Tentar novamente
                    </button>
                  </Alert>
                ) : (
                  <>
                    <TransactionGroup
                      title="Compras"
                      transactions={unallocatedPurchases}
                      currency={currency}
                    />
                    <TransactionGroup
                      title="Créditos"
                      transactions={unallocatedCredits}
                      currency={currency}
                    />
                    <p className="text-caption text-ink-muted">
                      A lista é uma amostra paginada.{' '}
                      <Link
                        to={`/transactions?accountId=${encodeURIComponent(accountId)}`}
                        className="font-medium text-action underline underline-offset-4"
                      >
                        Ver todas em Transações
                      </Link>
                      .
                    </p>
                  </>
                )}
              </div>
            ) : null}
          </section>

          <InstallmentsSection
            invoices={[detail as unknown as Invoice]}
            currency={currency}
            hasNextPage={false}
            isFetchingNextPage={false}
            onLoadMore={() => {}}
          />

          {showTransactions ? (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-ink">Movimentos do cartão</h2>
              <ul className="divide-y divide-line rounded-card border border-line bg-surface">
                {(pendingQuery.data?.items ?? []).map((transaction) => (
                  <li
                    key={transaction.id}
                    className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-body-sm font-medium text-ink">
                        {transaction.description || 'Sem descrição'}
                      </p>
                      <p className="text-caption text-ink-muted">
                        {formatDate(transaction.postedOn)}
                        {transaction.status === 'PENDING' ? ' · Pendente' : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'numeric shrink-0 text-body-sm font-semibold',
                        Number(transaction.amount) < 0 ? 'text-expense' : 'text-income',
                      )}
                    >
                      {formatMoney(transaction.amount, transaction.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      {detail && canPay && paymentOpen ? (
        <InvoicePaymentDialog
          invoiceId={detail.id}
          outstanding={detail.outstanding}
          currency={currency}
          context={`${account.alias ?? 'Cartão'} · ciclo ${formatDate(detail.cycleStart)} a ${formatDate(detail.cycleEnd)}`}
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
          onClose={() => setPaymentOpen(false)}
        />
      ) : null}

      {detail && itemDialog ? (
        <InvoiceItemDialog
          invoiceId={detail.id}
          cardAccountId={detail.cardAccountId}
          item={itemDialog === 'new' ? undefined : itemDialog}
          currency={currency}
          onClose={() => setItemDialog(null)}
        />
      ) : null}

      <Drawer
        open={settingsOpen}
        onClose={() => setSettings(false)}
        title="Ajustes do cartão"
        description="Nome de exibição, limite e ciclo."
        width="md"
      >
        <div className="space-y-4">
          {account.origin === 'IMPORTED' ? (
            <Card className="p-4">
              <h2 className="text-section-title font-semibold text-ink">Identificação</h2>
              <p className="mt-1 text-body-sm text-ink-muted">
                O nome de exibição é local. O nome original da instituição permanece preservado.
              </p>
              <div className="mt-3">
                <DisplayNameEditor
                  currentName={account.alias ?? null}
                  originalName={account.providerName ?? null}
                  customized={Boolean(account.nameCustomized)}
                  onRename={renameCard}
                  onReset={resetCardName}
                />
              </div>
            </Card>
          ) : null}
          <CardCycleSettings accountId={accountId} profile={profile} currency={currency} />
        </div>
      </Drawer>
    </div>
  )
}

function Metric({
  label,
  value,
  hint,
}: {
  readonly label: string
  readonly value: string
  readonly hint?: string
}) {
  return (
    <div className="min-w-0 rounded-card border border-line bg-surface p-4">
      <dt className="text-caption font-semibold tracking-[0.04em] text-ink-muted uppercase">
        {label}
      </dt>
      <dd className="numeric mt-2 text-metric-sm font-semibold text-ink">{value}</dd>
      {hint ? <dd className="mt-2 text-caption leading-relaxed text-ink-muted">{hint}</dd> : null}
    </div>
  )
}

function TransactionGroup({
  title,
  transactions,
  currency,
}: {
  readonly title: string
  readonly transactions: readonly Transaction[]
  readonly currency: string
}) {
  return (
    <div>
      <h3 className="text-caption font-semibold text-ink">
        {title} ({transactions.length})
      </h3>
      {transactions.length === 0 ? (
        <p className="mt-1 text-caption text-ink-muted">Nenhum item carregado nesta página.</p>
      ) : (
        <ul className="mt-1 divide-y divide-line rounded-control border border-line bg-surface">
          {transactions.map((transaction) => (
            <li
              key={transaction.id}
              className="flex items-baseline justify-between gap-3 px-3 py-2 text-body-sm"
            >
              <span className="min-w-0 truncate text-ink">
                {formatDate(transaction.postedOn)} · {transaction.description ?? 'Sem descrição'}
              </span>
              <span className="numeric shrink-0 font-semibold text-ink">
                {formatMoney(transaction.amount, currency)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
