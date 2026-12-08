import {
  accountsApi,
  cardsApi,
  transactionsApi,
  type Invoice,
  type Transaction,
} from '@/lib/api/finance'
import { useState, type ReactNode } from 'react'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { CalendarClock, CircleDollarSign, ReceiptText, Settings2, ShoppingCart } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/tabs'
import { formatDate, formatMoney, isPositiveDecimal, plural } from '@/lib/format'
import { INVOICE_STATUS_LABELS } from '@/lib/labels'
import { queryKeys } from '@/lib/query-keys'
import { cn } from '@/lib/cn'
import { ApiError } from '@/lib/api/problem'

import { CardCycleSettings } from '../components/CardCycleSettings'
import { InstallmentsSection } from '../components/InstallmentsSection'
import { InvoicePaymentDialog } from '../components/InvoicePaymentDialog'

type InvoiceTab = 'current' | 'history' | 'pending' | 'settings'

function parseTab(value: string | null): InvoiceTab {
  return value === 'history' || value === 'pending' || value === 'settings' ? value : 'current'
}

function absoluteAmount(value: string): string {
  return value.startsWith('-') ? value.slice(1) : value
}

function isCreditTransaction(transaction: Transaction): boolean {
  // Classificação pelo tipo decidido no domínio; o sinal isolado não define a natureza.
  return (
    transaction.type === 'CREDIT' ||
    transaction.type === 'REFUND' ||
    transaction.type === 'CHARGEBACK'
  )
}

/**
 * Faturas do cartão em abas: atual, histórico, compras pendentes/não alocadas e
 * configurações do ciclo. A fatura atual é somente OPEN; pagas e fechadas ficam
 * no histórico. Créditos não alocados aparecem separados das compras.
 */
export function InvoicesPage() {
  const { accountId = '' } = useParams<{ accountId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = parseTab(searchParams.get('tab'))
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null)

  const accountQuery = useQuery({
    queryKey: queryKeys.account(accountId),
    queryFn: () => accountsApi.account(accountId),
    enabled: Boolean(accountId),
  })
  const invoicesQuery = useInfiniteQuery({
    queryKey: queryKeys.invoicesByCard(accountId),
    queryFn: ({ pageParam }) => cardsApi.invoices(accountId, pageParam ?? undefined),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(accountId),
  })
  const transactionsQuery = useQuery({
    queryKey: queryKeys.transactionFilters({ accountId, scope: 'card-invoices' }),
    queryFn: () => transactionsApi.transactions({ limit: 100, accountId }),
    // Leitura secundária: só é necessária nas abas que exibem pendências e não alocadas.
    enabled: Boolean(accountId) && (tab === 'current' || tab === 'pending'),
  })
  const overviewQuery = useQuery({
    queryKey: queryKeys.cardOverview,
    queryFn: cardsApi.cardOverview,
  })

  const account = accountQuery.data
  const cardSummary = overviewQuery.data?.items.find((item) => item.accountId === accountId)
  const currency = account?.currency
  const invoices = invoicesQuery.data?.pages.flatMap((page) => page.items ?? []) ?? []
  const currentInvoice =
    invoices.find((invoice) => invoice.status === 'OPEN') ??
    (cardSummary?.currentInvoice?.status === 'OPEN' ? cardSummary.currentInvoice : null)
  const latestInvoice =
    [...invoices].sort((left, right) => right.cycleStart.localeCompare(left.cycleStart))[0] ??
    cardSummary?.latestInvoice ??
    cardSummary?.currentInvoice ??
    null
  const nextDueInvoice =
    cardSummary?.nextDueInvoice && isPositiveDecimal(cardSummary.nextDueInvoice.outstanding)
      ? cardSummary.nextDueInvoice
      : (invoices
          .filter((invoice) => invoice.status !== 'PAID' && isPositiveDecimal(invoice.outstanding))
          .sort((left, right) => left.dueDate.localeCompare(right.dueDate))[0] ?? null)
  // Fatura informada pelo banco não aceita pagamento manual: o valor vem da importação.
  const paymentTarget =
    (nextDueInvoice && isPositiveDecimal(nextDueInvoice.outstanding) ? nextDueInvoice : null) ??
    (currentInvoice && isPositiveDecimal(currentInvoice.outstanding) ? currentInvoice : null) ??
    (latestInvoice && isPositiveDecimal(latestInvoice.outstanding) ? latestInvoice : null)
  const history = currentInvoice
    ? invoices.filter((invoice) => invoice.id !== currentInvoice.id)
    : invoices
  const allTransactions = transactionsQuery.data?.items ?? []
  const pendingTransactions = currentInvoice
    ? allTransactions.filter(
        (transaction) =>
          transaction.status === 'PENDING' &&
          transaction.type === 'DEBIT' &&
          transaction.postedOn >= currentInvoice.cycleStart &&
          transaction.postedOn <= currentInvoice.cycleEnd,
      )
    : []
  // O total de pendentes só existe com a leitura autoritativa do overview; nunca somar a página.
  const pendingTotal = cardSummary?.pendingPurchaseTotal
  const pendingCount = cardSummary?.pendingPurchaseCount
  const unallocated = allTransactions.filter(
    (transaction) =>
      !transaction.invoiceId &&
      (transaction.status === 'POSTED' || transaction.status === 'RECONCILED'),
  )
  const unallocatedPurchases = unallocated.filter(
    (transaction) => !isCreditTransaction(transaction),
  )
  const unallocatedCredits = unallocated.filter(isCreditTransaction)
  // Totais não alocados só existem com a leitura autoritativa do overview. A página de
  // movimentos é um recorte e nunca substitui a contagem do domínio.
  const unallocatedPurchaseCount = cardSummary?.unallocatedPurchaseCount
  const unallocatedCreditCount = cardSummary?.unallocatedCreditCount
  const transactionsHasMore = transactionsQuery.data?.hasMore ?? false
  const transactionsHref = `/transactions?accountId=${encodeURIComponent(accountId)}`

  if (accountQuery.isLoading) {
    return (
      <div className="space-y-3" role="status" aria-live="polite">
        <span className="sr-only">Carregando cartão e moeda…</span>
        <Skeleton className="h-24 rounded-panel" />
        <Skeleton className="h-56 rounded-card" />
      </div>
    )
  }

  const accountNotFound =
    accountQuery.isError &&
    accountQuery.error instanceof ApiError &&
    accountQuery.error.status === 404

  if (!account || !currency) {
    if (accountNotFound) {
      return (
        <Alert variant="warning" title="Cartão não encontrado">
          Este cartão não existe ou não pertence ao seu usuário.{' '}
          <Link
            to="/cards"
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Voltar aos cartões
          </Link>
        </Alert>
      )
    }
    return (
      <Alert variant="danger" title="Moeda do cartão indisponível">
        {accountQuery.error instanceof ApiError
          ? accountQuery.error.message
          : 'Não foi possível identificar a moeda do cartão. Os valores e o pagamento ficam indisponíveis até a leitura da conta.'}{' '}
        <button
          type="button"
          onClick={() => void accountQuery.refetch()}
          className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
        >
          Tentar novamente
        </button>
      </Alert>
    )
  }

  function selectTab(next: string) {
    const params = new URLSearchParams(searchParams)
    if (next === 'current') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: false })
  }

  return (
    <div className="space-y-6">
      <Link
        to={`/cards/${accountId}`}
        className="inline-flex min-h-11 items-center text-body-sm font-medium text-action underline underline-offset-4 hover:text-action-hover"
      >
        ← Cartão
      </Link>

      <PageHeader
        overline="Cartões"
        title={`Faturas · ${account?.alias ?? 'Cartão'}`}
        meta={
          <>
            <Badge variant="neutral">{currency}</Badge>
          </>
        }
        actions={
          <Link to={`/cards/${accountId}`} className={cn(buttonVariants({ variant: 'secondary' }))}>
            <ReceiptText aria-hidden="true" className="size-4" />
            Abrir cartão
          </Link>
        }
      />

      {accountQuery.isError || invoicesQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar as faturas">
          {(accountQuery.error ?? invoicesQuery.error) instanceof ApiError
            ? ((accountQuery.error ?? invoicesQuery.error) as ApiError).message
            : 'Tente novamente em instantes.'}{' '}
          <button
            type="button"
            onClick={() => void invoicesQuery.refetch()}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        </Alert>
      ) : null}

      {transactionsQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar as transações do cartão">
          {transactionsQuery.error instanceof ApiError
            ? transactionsQuery.error.message
            : 'Os totais de pendentes e não alocadas podem estar incompletos.'}{' '}
          <button
            type="button"
            onClick={() => void transactionsQuery.refetch()}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        </Alert>
      ) : null}

      {overviewQuery.isError ? (
        <Alert variant="danger" title="Resumo do cartão indisponível">
          {overviewQuery.error instanceof ApiError
            ? overviewQuery.error.message
            : 'Os totais de pendentes e o próximo compromisso podem estar incompletos.'}{' '}
          <button
            type="button"
            onClick={() => void overviewQuery.refetch()}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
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

      {invoicesQuery.isLoading ? (
        <div className="space-y-3" role="status" aria-live="polite">
          <span className="sr-only">Carregando faturas…</span>
          <Skeleton className="h-56 rounded-card" />
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={selectTab}>
        <TabList label="Seções de faturas">
          <Tab value="current">Fatura atual</Tab>
          <Tab value="history">Histórico</Tab>
          <Tab value="pending">Compras pendentes</Tab>
          <Tab value="settings">Configurações</Tab>
        </TabList>

        <TabPanel value="current">
          <div className="space-y-4">
            {currentInvoice ? (
              <div className="space-y-4">
                <CurrentInvoiceSection
                  invoice={currentInvoice}
                  currency={currency}
                  pendingTransactions={pendingTransactions}
                  pendingTotal={pendingTotal}
                  pendingCount={pendingCount}
                  pendingUnavailable={overviewQuery.isError}
                  managedByProvider={currentInvoice.totalSource === 'PROVIDER_BILL'}
                  onPay={() => setPaymentOpen(true)}
                />
                {paymentTarget &&
                paymentTarget.id !== currentInvoice.id &&
                paymentTarget.totalSource !== 'PROVIDER_BILL' ? (
                  <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <p className="text-body-sm text-ink">
                      Fatura pendente:{' '}
                      <span className="numeric font-semibold">
                        {formatMoney(paymentTarget.outstanding, currency)}
                      </span>{' '}
                      · ciclo {formatDate(paymentTarget.cycleStart)} a{' '}
                      {formatDate(paymentTarget.cycleEnd)}.
                    </p>
                    <button
                      type="button"
                      onClick={() => setPaymentOpen(true)}
                      className={cn(buttonVariants({ variant: 'secondary' }))}
                    >
                      Registrar pagamento do ciclo vencido
                    </button>
                  </Card>
                ) : null}
              </div>
            ) : (
              <Card className="p-5">
                <h2 className="text-section-title font-semibold text-ink">
                  Nenhuma fatura aberta no ciclo atual
                </h2>
                <p className="mt-1 text-body-sm text-ink-muted">
                  {invoices.length > 0
                    ? 'O histórico continua disponível.'
                    : account?.cardProfile
                      ? 'Compras efetivadas aparecem aqui quando o ciclo gerar a primeira fatura.'
                      : 'Configure o ciclo do cartão para gerar faturas.'}
                </p>
                {latestInvoice ? (
                  <p className="mt-2 text-body-sm text-ink-muted">
                    Última fatura: {formatDate(latestInvoice.cycleStart)} a{' '}
                    {formatDate(latestInvoice.cycleEnd)} ·{' '}
                    {INVOICE_STATUS_LABELS[latestInvoice.status] ?? latestInvoice.status} · Total{' '}
                    {formatMoney(latestInvoice.total, currency)} · Restante{' '}
                    {formatMoney(latestInvoice.outstanding, currency)}
                  </p>
                ) : null}
                {nextDueInvoice ? (
                  <p className="mt-1 text-body-sm text-ink-muted">
                    Próximo vencimento com saldo: {formatDate(nextDueInvoice.dueDate)} · Restante{' '}
                    {formatMoney(nextDueInvoice.outstanding, currency)}
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  {!account?.cardProfile ? (
                    <Link
                      to={`/cards/${accountId}/invoices?tab=settings`}
                      className={cn(buttonVariants({ variant: 'primary' }))}
                    >
                      Configurar ciclo
                    </Link>
                  ) : null}
                  {paymentTarget && paymentTarget.totalSource !== 'PROVIDER_BILL' ? (
                    <button
                      type="button"
                      onClick={() => setPaymentOpen(true)}
                      className={cn(buttonVariants({ variant: 'primary' }))}
                    >
                      Registrar pagamento
                    </button>
                  ) : null}
                  {latestInvoice ? (
                    <Link
                      to={`/invoices/${latestInvoice.id}`}
                      className={cn(buttonVariants({ variant: 'secondary' }))}
                    >
                      Abrir última fatura
                    </Link>
                  ) : null}
                  {history.length > 0 ? (
                    <Link
                      to={`/cards/${accountId}/invoices?tab=history`}
                      className={cn(buttonVariants({ variant: 'secondary' }))}
                    >
                      Ver histórico
                    </Link>
                  ) : null}
                </div>
              </Card>
            )}
          </div>
        </TabPanel>

        <TabPanel value="history">
          <div className="space-y-3">
            <div>
              <h2 className="text-section-title font-semibold text-ink">Histórico de faturas</h2>
            </div>
            {history.length === 0 ? (
              <p className="rounded-card border border-line bg-surface p-4 text-body-sm text-ink-muted">
                Nenhuma fatura no histórico.
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {history.map((invoice) => (
                  <li key={invoice.id}>
                    <InvoiceHistoryCard invoice={invoice} currency={currency} />
                  </li>
                ))}
              </ul>
            )}
            {invoicesQuery.hasNextPage ? (
              <Button
                variant="secondary"
                loading={invoicesQuery.isFetchingNextPage}
                onClick={() => void invoicesQuery.fetchNextPage()}
              >
                Carregar mais faturas
              </Button>
            ) : null}
          </div>
        </TabPanel>

        <TabPanel value="pending">
          <div className="space-y-5">
            <div>
              <h2 className="text-section-title font-semibold text-ink">Compras pendentes</h2>
              <p className="text-caption text-ink-muted">
                Pendentes entram na fatura quando efetivadas.
              </p>
            </div>

            {currentInvoice ? (
              <Card className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-body-sm font-semibold text-ink">
                      Ciclo {formatDate(currentInvoice.cycleStart)} a{' '}
                      {formatDate(currentInvoice.cycleEnd)}
                    </p>
                    <p className="text-caption text-ink-muted">
                      {pendingCount !== undefined
                        ? plural(pendingCount, 'compra pendente', 'compras pendentes')
                        : 'Total de pendentes indisponível'}
                    </p>
                  </div>
                  <p className="numeric text-body-sm font-semibold text-expense">
                    {formatMoney(pendingTotal, currency)}
                  </p>
                </div>
                {pendingTransactions.length > 0 ? (
                  <ul className="mt-3 divide-y divide-line rounded-control border border-line">
                    {pendingTransactions.map((transaction) => (
                      <li
                        key={transaction.id}
                        className="flex items-baseline justify-between gap-3 px-3 py-2 text-body-sm"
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
                ) : transactionsQuery.isSuccess && pendingCount === 0 ? (
                  <p className="mt-3 text-body-sm text-ink-muted">
                    Nenhuma compra pendente neste ciclo.
                  </p>
                ) : transactionsQuery.isSuccess && pendingCount === undefined ? (
                  <p className="mt-3 text-body-sm text-ink-muted">Nenhuma compra pendente.</p>
                ) : null}
                {pendingCount !== undefined && pendingCount > pendingTransactions.length ? (
                  <p className="mt-3 text-caption text-ink-muted">
                    Mostrando {pendingTransactions.length} de {pendingCount}.{' '}
                    <Link
                      to={transactionsHref}
                      className="inline-flex min-h-11 items-center font-medium text-action underline underline-offset-4"
                    >
                      Ver todas em Transações
                    </Link>
                    .
                  </p>
                ) : null}
              </Card>
            ) : (
              <p className="rounded-card border border-line bg-surface p-4 text-body-sm text-ink-muted">
                Nenhuma compra pendente sem fatura aberta.
              </p>
            )}

            <section className="space-y-3" aria-labelledby="unallocated-heading">
              <div>
                <h2 id="unallocated-heading" className="text-section-title font-semibold text-ink">
                  Não alocadas
                </h2>
                <p className="text-caption text-ink-muted">Compras e créditos ainda sem fatura.</p>
              </div>

              <UnallocatedGroup
                title="Compras não alocadas"
                description={
                  account?.cardProfile
                    ? 'Compras ainda sem fatura.'
                    : 'Sem ciclo, as compras ficam não alocadas.'
                }
                icon={<ShoppingCart aria-hidden="true" className="size-4" />}
                transactions={unallocatedPurchases}
                count={unallocatedPurchaseCount}
                moreHref={transactionsHref}
                currency={currency}
                tone="expense"
                isLoading={transactionsQuery.isLoading}
                isError={transactionsQuery.isError}
                hasMore={transactionsHasMore}
                onRetry={() => void transactionsQuery.refetch()}
              />

              <UnallocatedGroup
                title="Créditos não alocados"
                description="Estornos e créditos abatem faturas futuras."
                icon={<CircleDollarSign aria-hidden="true" className="size-4" />}
                transactions={unallocatedCredits}
                count={unallocatedCreditCount}
                moreHref={transactionsHref}
                currency={currency}
                tone="income"
                isLoading={transactionsQuery.isLoading}
                isError={transactionsQuery.isError}
                hasMore={transactionsHasMore}
                onRetry={() => void transactionsQuery.refetch()}
              />
            </section>
          </div>
        </TabPanel>

        <TabPanel value="settings">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Settings2 aria-hidden="true" className="size-4 text-ink-muted" />
              <h2 className="text-section-title font-semibold text-ink">Ciclo do cartão</h2>
            </div>
            <CardCycleSettings
              accountId={accountId}
              profile={account?.cardProfile}
              currency={currency}
            />
          </div>
        </TabPanel>
      </Tabs>

      <InstallmentsSection
        invoices={invoices}
        currency={currency}
        hasNextPage={invoicesQuery.hasNextPage}
        isFetchingNextPage={invoicesQuery.isFetchingNextPage}
        onLoadMore={() => void invoicesQuery.fetchNextPage()}
      />

      {paymentOpen && paymentTarget ? (
        <InvoicePaymentDialog
          invoiceId={paymentTarget.id}
          outstanding={paymentTarget.outstanding}
          currency={currency}
          context={`${account.alias ?? 'Cartão'} · ciclo ${formatDate(paymentTarget.cycleStart)} a ${formatDate(paymentTarget.cycleEnd)}`}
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
    </div>
  )
}

function CurrentInvoiceSection({
  invoice,
  currency,
  pendingTransactions,
  pendingTotal,
  pendingCount,
  pendingUnavailable,
  managedByProvider,
  onPay,
}: {
  readonly invoice: Invoice
  readonly currency: string
  readonly pendingTransactions: readonly Transaction[]
  readonly pendingTotal?: string
  readonly pendingCount?: number
  readonly pendingUnavailable?: boolean
  /** Fatura informada pelo banco: o pagamento vem da importação, sem registro manual. */
  readonly managedByProvider?: boolean
  readonly onPay: () => void
}) {
  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-section-title font-semibold text-ink">Fatura atual</h2>
          <p className="mt-1 text-body-sm text-ink-muted">
            {formatDate(invoice.cycleStart)} a {formatDate(invoice.cycleEnd)} · fecha{' '}
            {formatDate(invoice.closingDate)} · vence {formatDate(invoice.dueDate)}
          </p>
        </div>
        <Badge variant={invoice.status === 'OVERDUE' ? 'expense' : 'info'}>
          {INVOICE_STATUS_LABELS[invoice.status] ?? invoice.status}
        </Badge>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Total" value={formatMoney(invoice.total, currency)} />
        <Metric label="Pago" value={formatMoney(invoice.paymentsTotal, currency)} />
        <Metric label="Restante" value={formatMoney(invoice.outstanding, currency)} />
        {pendingTotal !== undefined ? (
          <Metric
            label={`Pendentes (${pendingCount !== undefined ? pendingCount : pendingTransactions.length})`}
            value={formatMoney(pendingTotal, currency)}
          />
        ) : (
          <Metric label="Pendentes" value={pendingUnavailable ? 'Indisponível' : 'Não informado'} />
        )}
        {invoice.minimumPayment ? (
          <Metric label="Pagamento mínimo" value={formatMoney(invoice.minimumPayment, currency)} />
        ) : null}
        {isPositiveDecimal(invoice.appliedCredit) ? (
          <Metric label="Crédito aplicado" value={formatMoney(invoice.appliedCredit, currency)} />
        ) : null}
      </dl>

      {invoice.missingPurchases ? (
        <Alert variant="warning" title="Histórico do ciclo incompleto">
          Há pagamento registrado sem compras locais no ciclo. Concilie com o total da instituição
          ou registre um ajuste explícito.
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Link to={`/invoices/${invoice.id}`} className={cn(buttonVariants({ variant: 'primary' }))}>
          Abrir fatura atual
        </Link>
        {isPositiveDecimal(invoice.outstanding) && !managedByProvider ? (
          <button
            type="button"
            onClick={onPay}
            className={cn(buttonVariants({ variant: 'secondary' }))}
          >
            Registrar pagamento
          </button>
        ) : null}
        <Link
          to={`/cards/${invoice.cardAccountId}/invoices?tab=pending`}
          className={cn(buttonVariants({ variant: 'secondary' }))}
        >
          <CalendarClock aria-hidden="true" className="size-4" />
          Compras pendentes
        </Link>
      </div>
    </Card>
  )
}

function InvoiceHistoryCard({ invoice, currency }: { invoice: Invoice; currency: string }) {
  return (
    <Link
      to={`/invoices/${invoice.id}`}
      className="block h-full rounded-card border border-line bg-surface p-4 transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-body-sm font-semibold text-ink">
            {formatDate(invoice.cycleStart)} a {formatDate(invoice.cycleEnd)}
          </p>
          <p className="mt-1 text-caption text-ink-muted">Vence em {formatDate(invoice.dueDate)}</p>
        </div>
        <Badge
          variant={
            invoice.status === 'OVERDUE'
              ? 'expense'
              : invoice.status === 'PAID'
                ? 'income'
                : 'neutral'
          }
        >
          {INVOICE_STATUS_LABELS[invoice.status] ?? invoice.status}
        </Badge>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-body-sm">
        <div>
          <dt className="text-caption text-ink-muted">Total</dt>
          <dd className="numeric font-semibold text-ink">{formatMoney(invoice.total, currency)}</dd>
        </div>
        <div>
          <dt className="text-caption text-ink-muted">Pago</dt>
          <dd className="numeric font-semibold text-ink">
            {formatMoney(invoice.paymentsTotal, currency)}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-ink-muted">Restante</dt>
          <dd className="numeric font-semibold text-expense">
            {formatMoney(invoice.outstanding, currency)}
          </dd>
        </div>
        {invoice.minimumPayment ? (
          <div>
            <dt className="text-caption text-ink-muted">Mínimo</dt>
            <dd className="numeric font-semibold text-ink">
              {formatMoney(invoice.minimumPayment, currency)}
            </dd>
          </div>
        ) : null}
        {isPositiveDecimal(invoice.appliedCredit) ? (
          <div>
            <dt className="text-caption text-ink-muted">Crédito aplicado</dt>
            <dd className="numeric font-semibold text-ink">
              {formatMoney(invoice.appliedCredit, currency)}
            </dd>
          </div>
        ) : null}
      </dl>
      <div className="mt-2 flex flex-wrap gap-1">
        {invoice.officialOnly ? <Badge variant="warning">Sem detalhamento local</Badge> : null}
        {invoice.providerBill?.attributionState === 'AMBIGUOUS' ? (
          <Badge variant="warning">Revisão de pagamento</Badge>
        ) : null}
        {invoice.missingPurchases ? <Badge variant="warning">Histórico incompleto</Badge> : null}
        {invoice.providerBill ? (
          <Badge
            variant={
              invoice.providerBill.comparable === false
                ? 'warning'
                : invoice.providerBill.reconciled
                  ? 'income'
                  : 'warning'
            }
          >
            {invoice.providerBill.comparable === false
              ? `Fatura do banco em ${invoice.providerBill.currency ?? 'moeda não informada'}`
              : invoice.providerBill.reconciled
                ? 'Conciliada'
                : 'Divergente'}
          </Badge>
        ) : null}
      </div>
    </Link>
  )
}

function UnallocatedGroup({
  title,
  description,
  icon,
  transactions,
  count,
  moreHref,
  currency,
  tone,
  isLoading = false,
  isError = false,
  hasMore = false,
  onRetry,
}: {
  readonly title: string
  readonly description: string
  readonly icon: ReactNode
  readonly transactions: readonly Transaction[]
  readonly count?: number
  readonly moreHref: string
  readonly currency: string
  readonly tone: 'expense' | 'income'
  readonly isLoading?: boolean
  readonly isError?: boolean
  readonly hasMore?: boolean
  readonly onRetry?: () => void
}) {
  const showEmpty = !isLoading && !isError && transactions.length === 0 && count === 0
  const partial =
    transactions.length > 0 && (hasMore || (count !== undefined && count > transactions.length))
  return (
    <Card variant={transactions.length > 0 ? 'muted' : 'default'} className="p-4">
      <div className="flex items-start gap-2">
        <span className={tone === 'expense' ? 'text-expense' : 'text-income'}>{icon}</span>
        <div>
          <h3 className="text-body-sm font-semibold text-ink">
            {title} {count !== undefined ? <Badge variant="neutral">{count}</Badge> : null}
          </h3>
          <p className="mt-1 text-caption text-ink-muted">{description}</p>
        </div>
      </div>
      {isLoading ? (
        <p role="status" className="mt-3 text-caption text-ink-muted">
          Carregando itens…
        </p>
      ) : isError ? (
        <div className="mt-3 text-caption text-ink-muted">
          <p>Não foi possível carregar os itens.</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-1 inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
            >
              Tentar novamente
            </button>
          ) : null}
        </div>
      ) : transactions.length > 0 ? (
        <ul className="mt-3 divide-y divide-line rounded-control border border-line bg-surface">
          {transactions.map((transaction) => (
            <li
              key={transaction.id}
              className="flex items-baseline justify-between gap-3 px-3 py-2 text-body-sm"
            >
              <span className="min-w-0 truncate text-ink">
                {formatDate(transaction.postedOn)} · {transaction.description ?? 'Sem descrição'}
              </span>
              <span
                className={cn(
                  'numeric shrink-0 font-semibold',
                  tone === 'income' ? 'text-income' : 'text-expense',
                )}
              >
                {formatMoney(
                  tone === 'income' ? absoluteAmount(transaction.amount) : transaction.amount,
                  currency,
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : showEmpty ? (
        <p className="mt-3 text-caption text-ink-muted">Nenhum item.</p>
      ) : hasMore ? (
        <p className="mt-3 text-caption text-ink-muted">Há mais itens em Transações.</p>
      ) : count === undefined ? (
        <p className="mt-3 text-caption text-ink-muted">Total não informado.</p>
      ) : (
        <p className="mt-3 text-caption text-ink-muted">Nenhum item carregado nesta página.</p>
      )}
      {partial ? (
        <p className="mt-2 text-caption text-ink-muted">
          Mostrando {transactions.length} de {count ?? 'itens não informados'}.{' '}
          <Link
            to={moreHref}
            className="inline-flex min-h-11 items-center font-medium text-action underline underline-offset-4"
          >
            Ver todas em Transações
          </Link>
          .
        </p>
      ) : null}
    </Card>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-control border border-line bg-surface-muted p-3">
      <dt className="text-caption text-ink-muted">{label}</dt>
      <dd className="numeric mt-1 text-body-sm font-semibold text-ink">{value}</dd>
    </div>
  )
}
