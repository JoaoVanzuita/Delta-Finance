import { accountsApi, cardsApi, transactionsApi, type Invoice } from '@/lib/api/finance'
import { useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, ReceiptText, Settings2, Wallet } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/tabs'
import { DisplayNameEditor } from '@/components/DisplayNameEditor'
import { formatDate, formatDateTime, formatMoney, isPositiveDecimal, plural } from '@/lib/format'
import { invalidateCardViews } from '@/lib/invalidation'
import { CARD_STATUS_LABELS, INVOICE_STATUS_LABELS } from '@/lib/labels'
import { queryKeys } from '@/lib/query-keys'
import { cn } from '@/lib/cn'
import { ApiError } from '@/lib/api/problem'

import { CardCycleSettings } from '@/features/invoices/components/CardCycleSettings'
import { InstallmentsSection } from '@/features/invoices/components/InstallmentsSection'
import { InvoicePaymentDialog } from '@/features/invoices/components/InvoicePaymentDialog'
import { creditLimitSourceLabel, cycleSourceLabel, usedAmountSourceLabel } from '../sourceLabels'

type CardTab = 'summary' | 'invoices' | 'transactions' | 'settings'

function parseTab(value: string | null): CardTab {
  return value === 'invoices' || value === 'transactions' || value === 'settings'
    ? value
    : 'summary'
}

function isOpenInvoice(invoice: Invoice | null | undefined): invoice is Invoice {
  return invoice?.status === 'OPEN'
}

/**
 * Cartão de crédito em abas: resumo, faturas, transações e configurações.
 * “Fatura atual” só é usada para invoice OPEN; fechada/paga aparece como última.
 */
export function CardDetailPage() {
  const { accountId = '' } = useParams<{ accountId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const tab = parseTab(searchParams.get('tab'))
  const [paymentInvoice, setPaymentInvoice] = useState<Invoice | null>(null)
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null)

  const accountQuery = useQuery({
    queryKey: queryKeys.account(accountId),
    queryFn: () => accountsApi.account(accountId),
    enabled: Boolean(accountId),
  })
  const overviewQuery = useQuery({
    queryKey: queryKeys.cardOverview,
    queryFn: cardsApi.cardOverview,
  })
  const invoicesQuery = useInfiniteQuery({
    queryKey: queryKeys.invoicesByCard(accountId),
    queryFn: ({ pageParam }) => cardsApi.invoices(accountId, pageParam ?? undefined),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(accountId),
  })
  const transactionsQuery = useQuery({
    queryKey: queryKeys.transactionFilters({ accountId, scope: 'card' }),
    queryFn: () => transactionsApi.transactions({ limit: 100, accountId }),
    // Leitura secundária: só a aba de transações a consome.
    enabled: Boolean(accountId) && tab === 'transactions',
  })

  const account = accountQuery.data
  const card = overviewQuery.data?.items.find((item) => item.accountId === accountId)
  const profile = account?.cardProfile
  const invoices = invoicesQuery.data?.pages.flatMap((page) => page.items ?? []) ?? []
  const openInvoice =
    invoices.find((invoice) => isOpenInvoice(invoice)) ??
    (isOpenInvoice(card?.currentInvoice) ? card.currentInvoice : null)
  const latestInvoice =
    [...invoices].sort((left, right) => right.cycleStart.localeCompare(left.cycleStart))[0] ??
    card?.latestInvoice ??
    card?.currentInvoice ??
    null
  const otherInvoices = invoices.filter((invoice) => invoice.id !== openInvoice?.id)
  const highlightedInvoice = openInvoice ?? latestInvoice
  const payableInvoice =
    card?.nextDueInvoice && isPositiveDecimal(card.nextDueInvoice.outstanding)
      ? card.nextDueInvoice
      : openInvoice && isPositiveDecimal(openInvoice.outstanding)
        ? openInvoice
        : latestInvoice && isPositiveDecimal(latestInvoice.outstanding)
          ? latestInvoice
          : null
  const transactions = transactionsQuery.data?.items ?? []
  const queryError = accountQuery.error ?? overviewQuery.error ?? invoicesQuery.error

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

  function selectTab(next: string) {
    const params = new URLSearchParams(searchParams)
    if (next === 'summary') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: false })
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
    const hasTransient = [accountQuery, overviewQuery].some(
      (query) => query.isError && !(query.error instanceof ApiError && query.error.status === 404),
    )
    return (
      <Alert
        variant="danger"
        title={hasTransient ? 'Não foi possível carregar o cartão' : 'Cartão não encontrado'}
      >
        {queryError instanceof ApiError
          ? queryError.message
          : 'Não foi possível carregar o cartão.'}{' '}
        {hasTransient ? (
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

  const currency = account.currency

  return (
    <div className="space-y-6">
      <Link
        to="/cards"
        className="inline-flex min-h-11 items-center text-body-sm font-medium text-action underline underline-offset-4 hover:text-action-hover"
      >
        ← Cartões
      </Link>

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
              to={`/cards/${accountId}/invoices`}
              className={cn(buttonVariants({ variant: 'secondary' }))}
            >
              <ReceiptText aria-hidden="true" className="size-4" />
              Faturas
            </Link>
            <Link
              to={`/transactions?accountId=${accountId}`}
              className={cn(buttonVariants({ variant: 'secondary' }))}
            >
              <Wallet aria-hidden="true" className="size-4" />
              Transações
            </Link>
            {account.origin === 'IMPORTED' ? (
              <DisplayNameEditor
                currentName={account.alias ?? null}
                originalName={account.providerName ?? null}
                customized={Boolean(account.nameCustomized)}
                onRename={renameCard}
                onReset={resetCardName}
              />
            ) : null}
          </>
        }
      />

      {paymentNotice ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-card border border-income/30 bg-income/5 p-3 text-body-sm text-ink"
        >
          {paymentNotice}
        </p>
      ) : null}

      {queryError ? (
        <Alert variant="danger" title="Parte dos dados do cartão não carregou">
          {queryError instanceof ApiError
            ? queryError.message
            : 'Os valores disponíveis continuam visíveis; tente novamente.'}{' '}
          <button
            type="button"
            onClick={() => {
              if (accountQuery.isError) void accountQuery.refetch()
              if (overviewQuery.isError) void overviewQuery.refetch()
              if (invoicesQuery.isError) void invoicesQuery.refetch()
            }}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        </Alert>
      ) : null}

      <Tabs value={tab} onValueChange={selectTab}>
        <TabList label="Seções do cartão">
          <Tab value="summary">Resumo</Tab>
          <Tab value="invoices">Faturas</Tab>
          <Tab value="transactions">Transações</Tab>
          <Tab value="settings">Configurações</Tab>
        </TabList>

        <TabPanel value="summary">
          <div className="space-y-4">
            <Card variant="danger" className="p-5 sm:p-6">
              <p className="overline text-ink-muted">Saldo devedor</p>
              <p className="numeric mt-2 text-metric-xl font-bold tracking-tight text-expense">
                {formatMoney(card.outstanding, currency)}
              </p>
              <p className="mt-1 text-body-sm text-ink-muted">
                Soma das faturas não pagas. A diferença informada pela instituição aparece separada
                e não representa compras ainda não faturadas.
              </p>
              <p className="mt-2 text-caption text-ink-muted">
                {formatMoney(card.invoicedOutstanding, currency)} faturado ·{' '}
                {formatMoney(card.providerDifference, currency)} de diferença da instituição
              </p>
            </Card>

            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <Metric
                label="Limite total"
                value={
                  card.creditLimit == null
                    ? 'Não informado'
                    : formatMoney(card.creditLimit, currency)
                }
                hint={creditLimitSourceLabel(card.creditLimitSource) ?? undefined}
              />
              <Metric
                label={`Utilizado${card.usedAmountEstimated ? ' (estimativa)' : ''}`}
                value={formatMoney(card.usedAmount, currency)}
                hint={
                  card.usedAmountEstimated
                    ? 'Estimado pela dívida do cartão; faltam limite total e disponível oficiais.'
                    : card.creditLimitSource === 'USER'
                      ? 'Derivado do limite local e do disponível da instituição.'
                      : 'Diferença entre limite total e disponível informado.'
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
                label="Próximo vencimento"
                value={card.nextDueDate ? formatDate(card.nextDueDate) : 'Sem pendência'}
                hint={
                  card.nextDueInvoice
                    ? `Ciclo de ${formatDate(card.nextDueInvoice.cycleStart)} a ${formatDate(card.nextDueInvoice.cycleEnd)}.`
                    : undefined
                }
              />
              <Metric
                label="Crédito acumulado"
                value={formatMoney(profile?.creditBalance, currency)}
                hint="Crédito para próximas faturas."
              />
              <Metric label="Compras não alocadas" value={String(card.unallocatedCount ?? 0)} />
            </dl>
            <details className="text-caption text-ink-muted">
              <summary className="cursor-pointer font-medium text-ink">
                De onde vêm estes números
              </summary>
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

            {openInvoice ? (
              <InvoiceStrip invoice={openInvoice} currency={currency} current />
            ) : latestInvoice ? (
              <InvoiceStrip invoice={latestInvoice} currency={currency} latest />
            ) : (
              <Card className="p-5">
                <h2 className="text-section-title font-semibold text-ink">Nenhuma fatura gerada</h2>
                <p className="mt-1 text-body-sm text-ink-muted">
                  {profile
                    ? 'Compras efetivadas aparecem aqui quando o ciclo gerar a primeira fatura.'
                    : 'Configure o ciclo para que as compras sejam alocadas em faturas.'}
                </p>
              </Card>
            )}

            <div className="flex flex-wrap gap-2">
              {payableInvoice ? (
                <button
                  type="button"
                  onClick={() => setPaymentInvoice(payableInvoice)}
                  className={cn(buttonVariants({ variant: 'primary' }))}
                >
                  Registrar pagamento
                </button>
              ) : null}
              {highlightedInvoice ? (
                <Link
                  to={`/invoices/${highlightedInvoice.id}`}
                  className={cn(buttonVariants({ variant: 'secondary' }))}
                >
                  {openInvoice ? 'Abrir fatura atual' : 'Abrir última fatura'}
                </Link>
              ) : null}
            </div>

            <InstallmentsSection
              invoices={invoices}
              currency={currency}
              hasNextPage={invoicesQuery.hasNextPage}
              isFetchingNextPage={invoicesQuery.isFetchingNextPage}
              onLoadMore={() => void invoicesQuery.fetchNextPage()}
            />

            {card.unallocatedCount > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-warning/40 bg-warning-soft p-4">
                <p className="text-body-sm text-ink">
                  <strong className="font-semibold">
                    {plural(card.unallocatedCount, 'compra sem fatura', 'compras sem fatura')}
                  </strong>{' '}
                  — verifique o ciclo ou revise as compras não alocadas.
                </p>
                <Link
                  to={`/cards/${accountId}/invoices?tab=pending`}
                  className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
                >
                  Revisar compras
                </Link>
              </div>
            ) : null}

            {(card.pendingCount ?? 0) > 0 ? (
              <Alert
                variant="warning"
                title={`${plural(card.pendingCount ?? 0, 'transação pendente', 'transações pendentes')} no cartão`}
              >
                {openInvoice ? (
                  <Link
                    to={`/invoices/${openInvoice.id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
                  >
                    Abrir fatura atual
                  </Link>
                ) : (
                  'As compras ainda não faturadas aparecem no ciclo atual.'
                )}
              </Alert>
            ) : null}
          </div>
        </TabPanel>

        <TabPanel value="invoices">
          <div className="space-y-5">
            {invoicesQuery.isLoading ? (
              <p role="status" className="text-body-sm text-ink-muted">
                Carregando faturas…
              </p>
            ) : null}
            {invoicesQuery.isError ? (
              <Alert variant="danger" title="Faturas indisponíveis">
                {invoicesQuery.error instanceof ApiError
                  ? invoicesQuery.error.message
                  : 'Não foi possível carregar as faturas deste cartão.'}
              </Alert>
            ) : null}

            {openInvoice ? (
              <section className="space-y-3">
                <h2 className="text-section-title font-semibold text-ink">Fatura atual</h2>
                <InvoiceStrip invoice={openInvoice} currency={currency} current detailed />
              </section>
            ) : (
              <p className="rounded-card border border-line bg-surface p-4 text-body-sm text-ink-muted">
                Nenhuma fatura aberta no ciclo atual.
              </p>
            )}

            <section className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-section-title font-semibold text-ink">Histórico</h2>
                </div>
                <Link
                  to={`/cards/${accountId}/invoices`}
                  className="inline-flex min-h-11 items-center text-body-sm inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4 hover:text-action-hover"
                >
                  Abrir faturas
                </Link>
              </div>
              {otherInvoices.length === 0 ? (
                <p className="rounded-card border border-line bg-surface p-4 text-body-sm text-ink-muted">
                  Nenhuma fatura anterior.
                </p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {otherInvoices.map((invoice) => (
                    <li key={invoice.id}>
                      <InvoiceStrip invoice={invoice} currency={currency} />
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
            </section>
          </div>
        </TabPanel>

        <TabPanel value="transactions">
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-section-title font-semibold text-ink">Transações recentes</h2>
                <p className="text-caption text-ink-muted">
                  As 100 transações mais recentes do cartão, incluindo pendentes.
                </p>
              </div>
              <Link
                to={`/transactions?accountId=${accountId}`}
                className="inline-flex min-h-11 items-center text-body-sm inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4 hover:text-action-hover"
              >
                Ver todas
              </Link>
            </div>

            {transactionsQuery.isLoading ? (
              <p role="status" className="text-body-sm text-ink-muted">
                Carregando transações…
              </p>
            ) : null}
            {transactionsQuery.isError ? (
              <Alert variant="danger" title="Transações indisponíveis">
                {transactionsQuery.error instanceof ApiError
                  ? transactionsQuery.error.message
                  : 'Não foi possível carregar as transações do cartão.'}
              </Alert>
            ) : null}
            {transactionsQuery.isSuccess && transactions.length === 0 ? (
              <p className="rounded-card border border-line bg-surface p-4 text-body-sm text-ink-muted">
                Nenhuma transação encontrada.
              </p>
            ) : null}
            {transactions.length > 0 ? (
              <ul className="divide-y divide-line rounded-card border border-line bg-surface">
                {transactions.map((transaction) => (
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
                        {transaction.categoryName ? ` · ${transaction.categoryName}` : ''}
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
            ) : null}
          </div>
        </TabPanel>

        <TabPanel value="settings">
          <div className="space-y-4">
            <Card className="p-5">
              <div className="flex items-center gap-2">
                <Settings2 aria-hidden="true" className="size-4 text-ink-muted" />
                <h2 className="text-section-title font-semibold text-ink">Identificação</h2>
              </div>
              {account.origin === 'IMPORTED' ? (
                <div className="mt-3">
                  <p className="text-body-sm text-ink-muted">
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
                </div>
              ) : (
                <p className="mt-3 text-body-sm text-ink-muted">
                  Cartão manual: o nome é editado nos dados da conta.
                </p>
              )}
            </Card>

            <CardCycleSettings accountId={accountId} profile={profile} currency={currency} />
          </div>
        </TabPanel>
      </Tabs>

      {paymentInvoice ? (
        <InvoicePaymentDialog
          invoiceId={paymentInvoice.id}
          outstanding={paymentInvoice.outstanding}
          currency={currency}
          context={`${account.alias ?? 'Cartão'} · ciclo ${formatDate(paymentInvoice.cycleStart)} a ${formatDate(paymentInvoice.cycleEnd)}`}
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
          onClose={() => setPaymentInvoice(null)}
        />
      ) : null}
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
    <div className="rounded-card border border-line bg-surface p-4">
      <dt className="text-caption font-semibold tracking-[0.04em] text-ink-muted uppercase">
        {label}
      </dt>
      <dd className="numeric mt-2 text-metric-sm font-semibold text-ink">{value}</dd>
      {hint ? <dd className="mt-2 text-caption leading-relaxed text-ink-muted">{hint}</dd> : null}
    </div>
  )
}

function InvoiceStrip({
  invoice,
  currency,
  current = false,
  latest = false,
  detailed = false,
}: {
  readonly invoice: Invoice
  readonly currency: string
  readonly current?: boolean
  readonly latest?: boolean
  readonly detailed?: boolean
}) {
  return (
    <Link
      to={`/invoices/${invoice.id}`}
      className="block rounded-card border border-line bg-surface p-4 transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-body-sm font-semibold text-ink">
            {current ? 'Fatura atual' : latest ? 'Última fatura' : 'Fatura'} ·{' '}
            {formatDate(invoice.cycleStart)} a {formatDate(invoice.cycleEnd)}
          </p>
          <p className="mt-1 text-caption text-ink-muted">
            Fecha {formatDate(invoice.closingDate)} · vence {formatDate(invoice.dueDate)}
          </p>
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
      <dl className="mt-3 grid grid-cols-2 gap-2 text-body-sm sm:grid-cols-4">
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
          <dt className="text-caption text-ink-muted">Em aberto</dt>
          <dd className="numeric font-semibold text-expense">
            {formatMoney(invoice.outstanding, currency)}
          </dd>
        </div>
        {detailed ? (
          <div>
            <dt className="text-caption text-ink-muted">Crédito aplicado</dt>
            <dd className="numeric font-semibold text-ink">
              {formatMoney(invoice.appliedCredit, currency)}
            </dd>
          </div>
        ) : null}
      </dl>
      <div className="mt-2 flex flex-wrap gap-1">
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
              ? `Bill em ${invoice.providerBill.currency ?? 'moeda não informada'}`
              : invoice.providerBill.reconciled
                ? 'Conciliada'
                : 'Divergente'}
          </Badge>
        ) : null}
        {invoice.status === 'PARTIALLY_PAID' ? (
          <span className="inline-flex items-center gap-1 text-caption text-ink-muted">
            <CreditCard aria-hidden="true" className="size-3" />
            Pagamento parcial
          </span>
        ) : null}
      </div>
    </Link>
  )
}
