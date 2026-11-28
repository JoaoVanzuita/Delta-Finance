import { cardsApi, type CardOverviewItem, type Invoice } from '@/lib/api/finance'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CreditCard, ReceiptText, Wallet } from 'lucide-react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatPercent,
  isPositiveDecimal,
  plural,
} from '@/lib/format'
import { CARD_STATUS_LABELS, INVOICE_STATUS_LABELS } from '@/lib/labels'
import { queryKeys } from '@/lib/query-keys'
import { cn } from '@/lib/cn'
import { ApiError } from '@/lib/api/problem'
import { ConnectInstitutionLink } from '@/features/integration/components/ConnectInstitutionLink'
import { InvoicePaymentDialog } from '@/features/invoices/components/InvoicePaymentDialog'
import { creditLimitSourceLabel, cycleSourceLabel, usedAmountSourceLabel } from '../sourceLabels'

function invoiceIsCurrent(invoice: Invoice | null | undefined): invoice is Invoice {
  return invoice?.status === 'OPEN'
}

/**
 * Painel de cartões.
 *
 * O total consolidado usa apenas cartões em BRL. Cada cartão prioriza saldo
 * devedor, limite, utilização, disponível e próximo vencimento; a fatura é
 * rotulada como atual somente quando está OPEN.
 */
export function CardsPage() {
  const overviewQuery = useQuery({
    queryKey: queryKeys.cardOverview,
    queryFn: cardsApi.cardOverview,
  })

  const overview = overviewQuery.data
  const cards = overview?.items ?? []
  const foreignCards = cards.filter((card) => card.currency !== 'BRL')
  const brlCards = cards.filter((card) => card.currency === 'BRL')
  const knownLimitCount = brlCards.filter((card) => card.creditLimit != null).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartões de crédito"
        actions={
          <>
            <ConnectInstitutionLink from="cards" />
            <Link to="/accounts" className={cn(buttonVariants({ variant: 'secondary' }))}>
              <Wallet aria-hidden="true" className="size-4" />
              Ver contas
            </Link>
          </>
        }
      />

      {overviewQuery.isLoading ? (
        <div className="space-y-4" role="status" aria-live="polite">
          <span className="sr-only">Carregando cartões…</span>
          <Skeleton className="h-36 rounded-panel" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-72 rounded-card" />
            <Skeleton className="h-72 rounded-card" />
          </div>
        </div>
      ) : null}

      {overviewQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar os cartões">
          {overviewQuery.error instanceof ApiError
            ? overviewQuery.error.message
            : 'Tente novamente em instantes.'}{' '}
          <button
            type="button"
            onClick={() => void overviewQuery.refetch()}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        </Alert>
      ) : null}

      {overview && cards.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="size-5" />}
          title="Nenhum cartão de crédito"
          description="Conecte uma instituição para acompanhar seus cartões."
          action={<ConnectInstitutionLink from="cards" />}
        />
      ) : null}

      {overview && cards.length > 0 ? (
        <>
          <section aria-labelledby="cards-summary-heading" className="space-y-3">
            <h2 id="cards-summary-heading" className="sr-only">
              Resumo dos cartões
            </h2>
            <Card variant="danger" className="p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="overline text-ink-muted">Saldo devedor total</p>
                  <p className="numeric mt-2 text-metric-xl font-bold tracking-tight text-expense">
                    {brlCards.length === 0
                      ? 'Sem cartões em BRL'
                      : formatMoney(overview.totalOutstanding, 'BRL')}
                  </p>
                  <p className="mt-1 text-body-sm text-ink-muted">
                    Soma das faturas não pagas e das compras ainda não faturadas dos cartões em BRL.
                    Não é somado ao saldo em contas.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-body-sm">
                  <div>
                    <p className="text-caption text-ink-muted">
                      {knownLimitCount < brlCards.length
                        ? 'Limite total conhecido'
                        : 'Limite total'}
                    </p>
                    <p className="numeric font-semibold text-ink">
                      {brlCards.length === 0
                        ? 'Sem cartões em BRL'
                        : knownLimitCount === 0
                          ? 'Não informado'
                          : formatMoney(overview.totalLimit, 'BRL')}
                    </p>
                    {knownLimitCount > 0 && knownLimitCount < brlCards.length ? (
                      <p className="text-caption text-ink-muted">
                        Soma de {knownLimitCount} de {brlCards.length} cartões; ausência não é zero.
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-caption text-ink-muted">Cartões em BRL</p>
                    <p className="numeric font-semibold text-ink">{brlCards.length}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-caption text-ink-muted">Próximo vencimento</p>
                    <p className="font-semibold text-ink">
                      {overview.nextDueDate ? formatDate(overview.nextDueDate) : 'Sem pendência'}
                    </p>
                  </div>
                </div>
              </div>
              {foreignCards.length > 0 ? (
                <p className="mt-4 rounded-control border border-warning/35 bg-warning-soft p-3 text-caption text-ink">
                  {plural(foreignCards.length, 'cartão', 'cartões')} em outra moeda, fora do total
                  em BRL. Os valores aparecem abaixo na moeda original.
                </p>
              ) : null}
            </Card>
          </section>

          <section aria-label="Cartões" className="space-y-3">
            <ul className="grid gap-4 lg:grid-cols-2">
              {cards.map((card) => (
                <li key={card.accountId}>
                  <CardTile card={card} />
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  )
}

function CardTile({ card }: { readonly card: CardOverviewItem }) {
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null)
  const utilization = card.utilization == null ? null : Number(card.utilization)
  const hasOverdueInvoice = card.nextDueInvoice?.status === 'OVERDUE'
  const current = invoiceIsCurrent(card.currentInvoice) ? card.currentInvoice : null
  const lastInvoice = current ? null : (card.latestInvoice ?? card.currentInvoice)
  const highlighted = current ?? lastInvoice
  const payableInvoice =
    card.nextDueInvoice && isPositiveDecimal(card.nextDueInvoice.outstanding)
      ? card.nextDueInvoice
      : lastInvoice && isPositiveDecimal(lastInvoice.outstanding)
        ? lastInvoice
        : null

  return (
    <article className="flex h-full flex-col gap-4 rounded-card border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-body font-semibold text-ink">
            {card.alias ?? 'Cartão sem apelido'}
          </h3>
          <p className="mt-0.5 truncate text-caption text-ink-muted">
            {card.institutionName ?? 'Instituição não informada'} · {card.currency}
          </p>
          {card.brand || card.level || card.last4 ? (
            <p className="mt-1 truncate text-caption text-ink-muted">
              {[card.brand, card.level].filter(Boolean).join(' · ')}
              {card.last4 ? `${card.brand || card.level ? ' · ' : ''}•••• ${card.last4}` : ''}
            </p>
          ) : null}
        </div>
        <Badge variant={card.status === 'ACTIVE' ? 'neutral' : 'warning'}>
          {CARD_STATUS_LABELS[card.status] ?? card.status}
        </Badge>
      </div>

      {card.hasCycle ? (
        <div>
          <p className="text-caption text-ink-muted">Saldo devedor</p>
          <p className="numeric mt-1 text-metric-md font-semibold text-expense">
            {formatMoney(card.outstanding, card.currency)}
          </p>
          <p className="mt-1 text-caption text-ink-muted">
            {formatMoney(card.invoicedOutstanding, card.currency)} faturado ·{' '}
            {formatMoney(card.providerDifference, card.currency)} de diferença da instituição
          </p>
        </div>
      ) : (
        <div className="space-y-2 rounded-control border border-warning/40 bg-warning-soft p-3">
          <p className="text-body-sm font-semibold text-ink">Ciclo não configurado</p>
          <p className="text-caption text-ink-muted">
            Sem fechamento e vencimento, as compras ficam não alocadas e não geram faturas.
          </p>
          <Link
            to={`/cards/${card.accountId}/invoices?tab=settings`}
            className="inline-flex min-h-11 items-center rounded-control border border-line bg-surface px-3 text-caption font-semibold text-ink hover:bg-surface-muted"
          >
            Configurar ciclo
          </Link>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between text-caption text-ink-muted">
          <span>Utilização do limite</span>
          <span className="numeric">
            {utilization == null ? 'Não informada' : formatPercent(utilization)}
          </span>
        </div>
        {utilization == null ? null : (
          <div
            role="progressbar"
            aria-valuenow={Math.min(100, Math.max(0, utilization))}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Utilização do limite de ${card.alias ?? 'cartão'}`}
            className="mt-1 h-2 overflow-hidden rounded-pill bg-surface-muted"
          >
            <div
              className={cn(
                'h-full rounded-pill',
                utilization >= 90 ? 'bg-expense' : utilization >= 70 ? 'bg-warning' : 'bg-primary',
              )}
              style={{ width: `${Math.min(100, Math.max(0, utilization))}%` }}
            />
          </div>
        )}
        <dl className="mt-3 grid grid-cols-3 gap-2 text-caption">
          <div>
            <dt className="text-ink-muted">Limite total</dt>
            <dd className="numeric mt-0.5 font-semibold text-ink">
              {card.creditLimit == null
                ? 'Não informado'
                : formatMoney(card.creditLimit, card.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">
              Utilizado{card.usedAmountEstimated ? ' (estimativa)' : ''}
            </dt>
            <dd className="numeric mt-0.5 font-semibold text-ink">
              {formatMoney(card.usedAmount, card.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Disponível</dt>
            <dd className="numeric mt-0.5 font-semibold text-ink">
              {card.availableCreditLimit == null
                ? 'Não informado'
                : formatMoney(card.availableCreditLimit, card.currency)}
            </dd>
          </div>
        </dl>
        <details className="mt-2 text-caption text-ink-muted">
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
      </div>

      {highlighted ? (
        <div className="rounded-control border border-line bg-surface-muted p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-caption font-semibold text-ink">
                {current ? 'Fatura atual' : 'Última fatura'}
              </p>
              <p className="text-caption text-ink-muted">
                {formatDate(highlighted.cycleStart)} a {formatDate(highlighted.cycleEnd)} · fecha{' '}
                {formatDate(highlighted.closingDate)} · vence {formatDate(highlighted.dueDate)}
              </p>
            </div>
            <div className="text-right">
              <p className="numeric text-body-sm font-semibold text-ink">
                {formatMoney(highlighted.total, card.currency)}
              </p>
              <Badge
                variant={
                  highlighted.status === 'OVERDUE'
                    ? 'expense'
                    : highlighted.status === 'PAID'
                      ? 'income'
                      : 'neutral'
                }
              >
                {INVOICE_STATUS_LABELS[highlighted.status] ?? '—'}
              </Badge>
            </div>
          </div>
          <p className="mt-2 text-caption text-ink-muted">
            Pago {formatMoney(highlighted.paymentsTotal, card.currency)} · Restante{' '}
            {formatMoney(highlighted.outstanding, card.currency)}
          </p>
        </div>
      ) : null}

      {card.nextDueInvoice &&
      card.nextDueInvoice.id !== highlighted?.id &&
      isPositiveDecimal(card.nextDueInvoice.outstanding) ? (
        <div className="rounded-control border border-warning/40 bg-warning-soft p-3">
          <p className="text-caption font-semibold text-ink">Próximo vencimento com saldo</p>
          <p className="text-caption text-ink-muted">
            {formatDate(card.nextDueInvoice.cycleStart)} a{' '}
            {formatDate(card.nextDueInvoice.cycleEnd)} · vence{' '}
            {formatDate(card.nextDueInvoice.dueDate)} · restante{' '}
            {formatMoney(card.nextDueInvoice.outstanding, card.currency)}
          </p>
        </div>
      ) : null}

      {hasOverdueInvoice ? (
        <p className="rounded-control border border-expense/40 bg-expense-soft p-3 text-caption text-ink">
          Há fatura vencida com saldo devedor. O atraso prevalece sobre pagamentos parciais.
        </p>
      ) : null}

      {card.unallocatedCount > 0 ? (
        <p className="rounded-control border border-warning/40 bg-warning-soft p-3 text-caption text-ink">
          {plural(card.unallocatedCount, 'compra sem fatura', 'compras sem fatura')}.
        </p>
      ) : null}

      {paymentNotice ? (
        <p role="status" aria-live="polite" className="text-caption text-ink">
          {paymentNotice}
        </p>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-2">
        <Link
          to={`/cards/${card.accountId}`}
          className={cn(buttonVariants({ variant: 'primary', size: 'sm' }))}
        >
          Abrir cartão
        </Link>
        {payableInvoice ? (
          <button
            type="button"
            onClick={() => setPaymentOpen(true)}
            className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
          >
            <ReceiptText aria-hidden="true" className="size-4" />
            Registrar pagamento
          </button>
        ) : null}
        {highlighted ? (
          <Link
            to={`/invoices/${highlighted.id}`}
            className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
          >
            Abrir fatura
          </Link>
        ) : null}
        <Link
          to={`/cards/${card.accountId}/invoices`}
          className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
        >
          Faturas
        </Link>
        <Link
          to={`/transactions?accountId=${card.accountId}`}
          className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
        >
          Transações
        </Link>
      </div>

      {paymentOpen && payableInvoice ? (
        <InvoicePaymentDialog
          invoiceId={payableInvoice.id}
          outstanding={payableInvoice.outstanding}
          currency={card.currency}
          context={`${card.alias ?? 'Cartão'} · ciclo ${formatDate(payableInvoice.cycleStart)} a ${formatDate(payableInvoice.cycleEnd)}`}
          onRecorded={(remaining, credit) =>
            setPaymentNotice(
              remaining
                ? `Pagamento registrado. Restante: ${formatMoney(remaining, card.currency)}.${
                    credit && isPositiveDecimal(credit)
                      ? ` Crédito: ${formatMoney(credit, card.currency)}.`
                      : ''
                  }`
                : 'Pagamento registrado. Consulte a fatura para o restante atualizado.',
            )
          }
          onClose={() => setPaymentOpen(false)}
        />
      ) : null}
    </article>
  )
}
