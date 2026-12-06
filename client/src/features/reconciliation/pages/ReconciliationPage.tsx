import { useState } from 'react'

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, GitCompareArrows, X } from 'lucide-react'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Drawer } from '@/components/ui/drawer'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import {
  reconciliationApi,
  transactionsApi,
  type InternalMatch,
  type InternalMatchLegView,
  type Transaction,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { cn } from '@/lib/cn'
import { formatDate, formatMoney } from '@/lib/format'
import { invalidateReconciliationViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { TRANSACTION_STATUS_LABELS, TRANSACTION_TYPE_LABELS } from '@/lib/labels'

const RECONCILIATION_LABELS: Record<string, string> = {
  NONE: 'Nenhuma correspondência',
  PENDING_MATCH: 'Aguardando confirmação',
  MATCHED: 'Movimento interno conciliado',
  SOURCE_REMOVED: 'Removida na origem',
}

const KIND_TITLES: Record<string, string> = {
  TRANSFER: 'Transferência entre contas',
  CARD_PAYMENT: 'Pagamento de fatura',
}

interface DetailTarget {
  readonly id: string
  readonly accountName: string
  readonly match: InternalMatch
}

function dayLabel(days: number): string {
  return days === 1 ? '1 dia' : `${days} dias`
}

function missingLegTitle(hasDebit: boolean, hasCredit: boolean): string {
  if (!hasDebit && !hasCredit) return 'Pernas indisponíveis'
  return hasDebit ? 'Perna de entrada indisponível' : 'Perna de saída indisponível'
}

/**
 * Confirmar transferências como fila de exceções.
 *
 * As duas pernas vêm da própria sugestão (`match.debit`/`match.credit`), decifradas e
 * calculadas no backend. A tela nunca carrega “100 transações recentes” nem recalcula
 * diferença monetária; o motivo financeiro fica sob demanda.
 */
export function ReconciliationPage() {
  const queryClient = useQueryClient()
  const [detail, setDetail] = useState<DetailTarget | null>(null)
  const [decision, setDecision] = useState<string | null>(null)

  const matchesQuery = useInfiniteQuery({
    queryKey: queryKeys.internalMatches,
    queryFn: ({ pageParam }) => reconciliationApi.internalMatches('PENDING', pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
  })
  const confirm = useMutation({
    mutationFn: (id: string) => reconciliationApi.confirmMatch(id),
    onSuccess: async () => {
      setDecision(
        'Correspondência confirmada. A transferência permanece fora de receita e despesa.',
      )
      await invalidateReconciliationViews(queryClient)
    },
  })
  const reject = useMutation({
    mutationFn: (id: string) => reconciliationApi.rejectMatch(id),
    onSuccess: async () => {
      setDecision('Sugestão rejeitada. O par não será reapresentado nesta versão de critérios.')
      await invalidateReconciliationViews(queryClient)
    },
  })

  const matches = matchesQuery.data?.pages.flatMap((page) => page.items) ?? []
  const busy = confirm.isPending || reject.isPending
  const mutationError = confirm.error ?? reject.error

  return (
    <div className="space-y-6">
      <PageHeader
        title="Confirmar transferências"
        description="Transferências internas e pagamentos de fatura não são receita nem despesa. Confirme apenas quando as duas pernas corresponderem."
      />

      {matchesQuery.isLoading ? (
        <div className="space-y-3" role="status" aria-live="polite">
          <span className="sr-only">Carregando sugestões…</span>
          <Skeleton className="h-64 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      ) : null}

      {matchesQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar as sugestões">
          <p>
            {matchesQuery.error instanceof ApiError
              ? matchesQuery.error.message
              : 'Tente novamente em instantes.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2"
            onClick={() => void matchesQuery.refetch()}
          >
            Tentar novamente
          </Button>
        </Alert>
      ) : null}

      {decision ? (
        <p
          role="status"
          className="rounded-control border border-income/35 bg-income-soft p-3 text-body-sm text-ink"
        >
          {decision}
        </p>
      ) : null}

      {mutationError ? (
        <Alert variant="danger" title="Não foi possível registrar a decisão">
          {mutationError instanceof ApiError
            ? mutationError.message
            : 'Tente novamente sem sair da página.'}
        </Alert>
      ) : null}

      {matchesQuery.isSuccess && matches.length === 0 ? (
        <EmptyState
          icon={<GitCompareArrows className="size-5" />}
          title="Nenhuma sugestão pendente"
          description="Novas sugestões aparecem após a sincronização. Transferências e pagamentos de fatura já confirmados ficam fora de receita e despesa."
        />
      ) : null}

      <ul className="space-y-4" aria-label="Sugestões pendentes">
        {matches.map((match) => (
          <li key={match.id} className="min-w-0">
            <MatchCard
              match={match}
              busy={busy}
              confirming={confirm.isPending && confirm.variables === match.id}
              rejecting={reject.isPending && reject.variables === match.id}
              onConfirm={() => confirm.mutate(match.id)}
              onReject={() => reject.mutate(match.id)}
              onOpenDetail={(leg) => setDetail({ id: leg.id, accountName: leg.accountName, match })}
            />
          </li>
        ))}
      </ul>

      {matchesQuery.hasNextPage ? (
        <Button
          type="button"
          variant="secondary"
          loading={matchesQuery.isFetchingNextPage}
          loadingLabel="Carregando…"
          onClick={() => void matchesQuery.fetchNextPage()}
        >
          Carregar mais sugestões
        </Button>
      ) : null}

      <TransactionDetailDrawer detail={detail} onClose={() => setDetail(null)} />
    </div>
  )
}

function MatchCard({
  match,
  busy,
  confirming,
  rejecting,
  onConfirm,
  onReject,
  onOpenDetail,
}: {
  readonly match: InternalMatch
  readonly busy: boolean
  readonly confirming: boolean
  readonly rejecting: boolean
  readonly onConfirm: () => void
  readonly onReject: () => void
  readonly onOpenDetail: (leg: InternalMatchLegView) => void
}) {
  const debit = match.debit ?? null
  const credit = match.credit ?? null
  const missingLeg = !debit || !credit
  const sameCurrency = Boolean(debit && credit && debit.currency === credit.currency)
  const canConfirm = Boolean(debit && credit && sameCurrency)
  const difference = match.differenceAmount ?? null
  const hasDifference = difference !== null && Number(difference) !== 0
  const currency = debit?.currency ?? credit?.currency
  const kindTitle = KIND_TITLES[match.kind] ?? 'Correspondência entre lançamentos'

  return (
    <Card className="min-w-0 space-y-4 p-4 sm:p-5">
      <div className="min-w-0">
        <h2 className="text-section-title font-semibold break-words text-ink [overflow-wrap:anywhere]">
          {kindTitle}
        </h2>
        <p className="mt-1 text-caption text-ink-muted">
          Sugestão automática. Nada é alterado antes da sua decisão.
        </p>
      </div>

      {missingLeg ? (
        <Alert variant="warning" title={missingLegTitle(Boolean(debit), Boolean(credit))}>
          Um dos lançamentos desta sugestão não está mais disponível. A confirmação está bloqueada;
          rejeite a sugestão ou aguarde uma nova sincronização.
        </Alert>
      ) : !sameCurrency ? (
        <Alert variant="warning" title="Moedas diferentes">
          As pernas estão em {debit?.currency} e {credit?.currency}. Nenhuma conversão é feita; a
          confirmação está bloqueada.
        </Alert>
      ) : null}

      <div className="grid items-stretch gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <MatchLeg label="Saída" leg={debit} onOpenDetail={onOpenDetail} />
        <div className="flex items-center justify-center py-1 text-ink-muted" aria-hidden="true">
          <ArrowRight className="size-5 rotate-90 md:rotate-0" />
        </div>
        <MatchLeg label="Entrada" leg={credit} onOpenDetail={onOpenDetail} />
      </div>

      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 rounded-control border p-3 text-body-sm',
          missingLeg || !sameCurrency
            ? 'border-warning/40 bg-warning-soft'
            : hasDifference
              ? 'border-warning/40 bg-warning-soft'
              : 'border-income/35 bg-income-soft',
        )}
      >
        <span className="min-w-0 font-medium break-words text-ink [overflow-wrap:anywhere]">
          {missingLeg
            ? 'Diferença indisponível'
            : sameCurrency
              ? difference !== null
                ? `Diferença: ${formatMoney(difference, currency ?? 'BRL')}`
                : 'Diferença indisponível'
              : 'Moedas diferentes — diferença não calculada'}
          {match.differenceDays != null ? ` · ${dayLabel(match.differenceDays)}` : ''}
        </span>
      </div>

      <details className="min-w-0 rounded-control border border-line">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-body-sm font-medium text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas focus-visible:outline-none">
          Por que sugerimos?
          <span className="text-caption font-normal text-ink-muted">Motivo financeiro</span>
        </summary>
        <div className="space-y-2 border-t border-line px-3 py-3 text-body-sm text-ink-muted">
          {match.reason ? (
            <p className="break-words [overflow-wrap:anywhere]">{match.reason}</p>
          ) : (
            <p>O par foi identificado pelo valor, pela data e pelas contas envolvidas.</p>
          )}
          <p className="text-caption">
            A tolerância é de até 0,5% do maior valor (mínimo R$ 0,01), com ±3 dias para
            transferência e ±7 dias para pagamento de fatura. Nenhuma sugestão é confirmada
            automaticamente.
          </p>
        </div>
      </details>

      <div className="flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          onClick={onConfirm}
          disabled={busy || !canConfirm}
          loading={confirming}
          loadingLabel="Confirmando…"
          leadingIcon={<Check aria-hidden="true" className="size-4" />}
        >
          Confirmar correspondência
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={onReject}
          disabled={busy}
          loading={rejecting}
          loadingLabel="Rejeitando…"
          leadingIcon={<X aria-hidden="true" className="size-4" />}
        >
          Rejeitar
        </Button>
      </div>
    </Card>
  )
}

function MatchLeg({
  label,
  leg,
  onOpenDetail,
}: {
  readonly label: string
  readonly leg: InternalMatchLegView | null
  readonly onOpenDetail: (leg: InternalMatchLegView) => void
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-control border border-line bg-surface-muted p-3">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <p className="text-caption font-semibold tracking-[0.04em] text-ink-muted uppercase">
          {label}
        </p>
        {leg ? (
          <Badge variant={leg.status === 'PENDING' ? 'warning' : 'neutral'}>
            {TRANSACTION_STATUS_LABELS[leg.status] ?? leg.status}
          </Badge>
        ) : null}
      </div>
      {leg ? (
        <>
          <p className="mt-2 text-body-sm font-medium break-words text-ink [overflow-wrap:anywhere]">
            {leg.description || 'Sem descrição'}
          </p>
          <p className="mt-1 text-caption break-words text-ink-muted [overflow-wrap:anywhere]">
            {leg.accountName}
          </p>
          <p className="text-caption text-ink-muted">{formatDate(leg.postedOn)}</p>
          <p
            className={cn(
              'numeric mt-2 text-metric-sm font-semibold',
              leg.amount.startsWith('-') ? 'text-expense' : 'text-income',
            )}
          >
            {formatMoney(leg.amount, leg.currency)}
          </p>
          <div className="mt-auto pt-3">
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => onOpenDetail(leg)}
              aria-label={`Abrir transação: ${leg.description || label}`}
            >
              Abrir transação
            </Button>
          </div>
        </>
      ) : (
        <p className="mt-2 text-body-sm text-ink-muted" aria-hidden="true">
          —
        </p>
      )}
    </div>
  )
}

function TransactionDetailDrawer({
  detail,
  onClose,
}: {
  readonly detail: DetailTarget | null
  readonly onClose: () => void
}) {
  const detailQuery = useQuery({
    queryKey: queryKeys.transactionDetail(detail?.id ?? ''),
    queryFn: () => transactionsApi.transaction(detail?.id ?? ''),
    enabled: Boolean(detail),
  })

  return (
    <Drawer
      open={Boolean(detail)}
      onClose={onClose}
      title="Detalhes da transação"
      width="md"
      footer={
        <Button type="button" variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      {detailQuery.isLoading ? (
        <div className="space-y-3" role="status" aria-live="polite">
          <span className="sr-only">Carregando transação…</span>
          <Skeleton className="h-6 w-2/3" />
          <Skeleton lines={3} />
        </div>
      ) : null}

      {detailQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar a transação">
          <p>
            {detailQuery.error instanceof ApiError
              ? detailQuery.error.message
              : 'Tente novamente em instantes.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2 min-h-11"
            onClick={() => void detailQuery.refetch()}
          >
            Tentar novamente
          </Button>
        </Alert>
      ) : null}

      {detailQuery.data ? (
        <TransactionDetail
          transaction={detailQuery.data}
          accountName={detail?.accountName ?? 'Conta não identificada'}
          match={detail?.match}
        />
      ) : null}
    </Drawer>
  )
}

function TransactionDetail({
  transaction,
  accountName,
  match,
}: {
  readonly transaction: Transaction
  readonly accountName: string
  readonly match?: InternalMatch
}) {
  const difference = match?.differenceAmount ?? null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-section-title font-semibold break-words text-ink [overflow-wrap:anywhere]">
            {transaction.description || 'Sem descrição'}
          </h3>
          <p className="mt-1 text-caption text-ink-muted">
            {formatDate(transaction.postedOn)} ·{' '}
            {TRANSACTION_TYPE_LABELS[transaction.type] ?? transaction.type}
          </p>
        </div>
        <p
          className={cn(
            'numeric text-metric-sm font-semibold',
            transaction.amount.startsWith('-') ? 'text-expense' : 'text-income',
          )}
        >
          {formatMoney(transaction.amount, transaction.currency)}
        </p>
      </div>

      <div className="flex flex-wrap gap-1">
        <Badge variant={transaction.status === 'PENDING' ? 'warning' : 'neutral'}>
          {TRANSACTION_STATUS_LABELS[transaction.status] ?? transaction.status}
        </Badge>
        <Badge variant="neutral">
          {transaction.source === 'IMPORTED' ? 'Importada' : 'Manual'}
        </Badge>
        {transaction.currency !== 'BRL' ? (
          <Badge variant="warning">Moeda {transaction.currency}</Badge>
        ) : null}
      </div>

      <dl className="grid gap-x-4 gap-y-2 rounded-card border border-line bg-surface-muted p-4 text-body-sm sm:grid-cols-[160px_1fr]">
        <dt className="text-ink-muted">Conta</dt>
        <dd className="min-w-0 break-words text-ink [overflow-wrap:anywhere]">{accountName}</dd>
        <dt className="text-ink-muted">Confirmar transferências</dt>
        <dd className="text-ink">
          {transaction.reconciliationState
            ? (RECONCILIATION_LABELS[transaction.reconciliationState] ??
              transaction.reconciliationState)
            : 'Não informada'}
        </dd>
        <dt className="text-ink-muted">Moeda</dt>
        <dd className="text-ink">{transaction.currency}</dd>
      </dl>

      {match ? (
        <details className="min-w-0 rounded-control border border-line">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-body-sm font-medium text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas focus-visible:outline-none">
            Por que esta sugestão?
            <span className="text-caption font-normal text-ink-muted">Motivo financeiro</span>
          </summary>
          <div className="space-y-2 border-t border-line px-3 py-3 text-body-sm text-ink-muted">
            {match.reason ? (
              <p className="break-words [overflow-wrap:anywhere]">{match.reason}</p>
            ) : (
              <p>O par foi identificado pelo valor, pela data e pelas contas envolvidas.</p>
            )}
            <p>
              {difference !== null
                ? `Diferença entre os lançamentos: ${formatMoney(difference, transaction.currency)}`
                : 'Diferença indisponível para esta sugestão.'}
              {match.differenceDays != null
                ? ` · ${dayLabel(match.differenceDays)} entre os movimentos`
                : ''}
            </p>
          </div>
        </details>
      ) : null}
    </div>
  )
}
