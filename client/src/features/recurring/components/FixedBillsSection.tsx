import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import {
  accountsApi,
  categoriesApi,
  recurringApi,
  type RecurringOccurrence,
} from '@/lib/api/finance'
import { queryKeys } from '@/lib/query-keys'

import { Money } from '@/components/ui/v2'
import { cn } from '@/lib/cn'

import { monthBounds, OCCURRENCE_STATUS_LABELS, SOURCE_PURGED } from '../labels'
import { AgendaFeedback } from './AgendaFeedback'
import { MatchReview } from './MatchReview'
import { OccurrenceDetailDialog } from './OccurrenceDetailDialog'
import { RuleEditor } from './RuleEditor'
import { Alert } from '@/components/ui/alert'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'

type Overlay =
  | { readonly kind: 'detail'; readonly id: string }
  | { readonly kind: 'search'; readonly id: string }
  | { readonly kind: 'editor' }
  | null

function dayOf(date: string): string {
  return date.slice(8, 10)
}

function StatusMark({ occurrence }: { readonly occurrence: RecurringOccurrence }) {
  if (occurrence.skipped) {
    return (
      <span
        role="img"
        aria-label="Não pagar este mês"
        className="size-6 shrink-0 rounded-pill border-2 border-dashed border-ink-faint"
      />
    )
  }
  if (occurrence.status === 'PAID') {
    return (
      <span
        role="img"
        aria-label={OCCURRENCE_STATUS_LABELS.PAID}
        className="flex size-6 shrink-0 items-center justify-center rounded-pill bg-income text-white"
      >
        <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
      </span>
    )
  }
  const overdue = occurrence.status === 'OVERDUE'
  return (
    <span
      role="img"
      aria-label={overdue ? OCCURRENCE_STATUS_LABELS.OVERDUE : OCCURRENCE_STATUS_LABELS.DUE}
      className={cn(
        'size-6 shrink-0 rounded-pill border-2',
        overdue ? 'border-danger' : 'border-ink-faint',
      )}
    />
  )
}

/**
 * Contas fixas do mês em uma lista: paga, a vencer ou atrasada. Tocar na linha abre o detalhe
 * (associar, "não pagar este mês"); regras e identificação ficam em `/recurring`.
 */
export function FixedBillsSection({ month }: { readonly month: string }) {
  return (
    <ValueVisibilityProvider>
      <Bills month={month} />
    </ValueVisibilityProvider>
  )
}

function Bills({ month }: { readonly month: string }) {
  const queryClient = useQueryClient()
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [purged, setPurged] = useState(false)
  const bounds = monthBounds(month)
  const filters = { ...bounds }
  const rules = useQuery({
    queryKey: queryKeys.recurringRules,
    queryFn: () => recurringApi.rules(),
  })
  const agenda = useInfiniteQuery({
    queryKey: queryKeys.recurringAgenda(filters),
    queryFn: ({ pageParam }) => recurringApi.agenda({ ...filters, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  })
  const accounts = useQuery({ queryKey: queryKeys.accounts, queryFn: () => accountsApi.accounts() })
  const categories = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => categoriesApi.categories(),
  })

  const items = (agenda.data?.pages.flatMap((page) => page.items) ?? [])
    .filter((occurrence) => occurrence.direction === 'EXPENSE')
    .sort((left, right) => left.expectedOn.localeCompare(right.expectedOn))
  const counted = items.filter((occurrence) => !occurrence.skipped)
  const paid = counted.filter((occurrence) => occurrence.status === 'PAID').length
  const noRules = rules.isSuccess && (rules.data?.items.length ?? 0) === 0
  const error = agenda.error ?? rules.error

  function sourcePurged() {
    setOverlay(null)
    setPurged(true)
    queryClient.removeQueries({ queryKey: queryKeys.recurring })
  }

  return (
    <section id="contas-fixas" aria-labelledby="fixas-title" className="scroll-mt-4 pt-7">
      <div className="flex items-baseline justify-between px-2 pb-2.5">
        <h2 id="fixas-title" className="text-[1.0625rem] font-semibold text-ink">
          Contas fixas
        </h2>
        {counted.length > 0 ? (
          <span className="numeric text-secondary text-ink-muted">
            {paid} de {counted.length} {counted.length === 1 ? 'paga' : 'pagas'}
          </span>
        ) : null}
      </div>
      {purged ? <Alert variant="warning">{SOURCE_PURGED}</Alert> : null}
      {error ? (
        <AgendaFeedback
          error={error}
          onRetry={() => {
            void agenda.refetch()
            void rules.refetch()
          }}
        />
      ) : agenda.isPending || rules.isPending ? (
        <AgendaFeedback loading />
      ) : (
        <ul className="divide-y divide-divider overflow-hidden rounded-card bg-surface py-1">
          {items.map((occurrence) => {
            const done = occurrence.status === 'PAID' || occurrence.skipped
            return (
              <li key={occurrence.id}>
                <button
                  type="button"
                  onClick={() => setOverlay({ kind: 'detail', id: occurrence.id })}
                  aria-label={`${occurrence.name}, dia ${dayOf(occurrence.expectedOn)}`}
                  className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                >
                  <StatusMark occurrence={occurrence} />
                  <span
                    className={cn(
                      'min-w-0 flex-1 truncate text-copy',
                      done ? 'text-ink-muted' : 'text-ink',
                    )}
                  >
                    {occurrence.name}
                  </span>
                  <span
                    className={cn(
                      'w-11 text-secondary',
                      occurrence.status === 'OVERDUE'
                        ? 'font-semibold text-danger'
                        : 'text-ink-faint',
                    )}
                  >
                    {dayOf(occurrence.expectedOn)}
                  </span>
                  <span className={cn('w-20 text-right text-copy', done && 'text-ink-muted')}>
                    {occurrence.amount == null ? (
                      <span className="text-secondary text-ink-muted">Em aberto</span>
                    ) : (
                      <Money value={occurrence.amount} bare tone={done ? 'muted' : 'ink'} />
                    )}
                  </span>
                </button>
              </li>
            )
          })}
          {items.length === 0 ? (
            <li className="px-4 py-3 text-copy text-ink-muted">
              {noRules
                ? 'Cadastre contas que se repetem para acompanhar o que falta pagar.'
                : 'Nenhuma conta fixa neste mês.'}
            </li>
          ) : null}
          <li className="flex items-center justify-between gap-3 px-4 py-1">
            <button
              type="button"
              onClick={() => setOverlay({ kind: 'editor' })}
              className="flex min-h-11 items-center gap-2 text-copy text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Plus aria-hidden="true" className="size-4" />
              Nova conta fixa
            </button>
            {noRules ? null : (
              <Link to="/recurring" className="text-secondary text-primary hover:underline">
                Gerenciar
              </Link>
            )}
          </li>
        </ul>
      )}

      {overlay?.kind === 'detail' ? (
        <OccurrenceDetailDialog
          occurrenceId={overlay.id}
          onImpact={() => undefined}
          onSearch={() => setOverlay({ kind: 'search', id: overlay.id })}
          onClose={() => setOverlay(null)}
          onSourcePurged={sourcePurged}
        />
      ) : null}
      {overlay?.kind === 'search' ? (
        <MatchReview
          occurrenceId={overlay.id}
          onClose={() => setOverlay(null)}
          onConfirmed={() => setOverlay({ kind: 'detail', id: overlay.id })}
          onSourcePurged={sourcePurged}
        />
      ) : null}
      {overlay?.kind === 'editor' ? (
        <RuleEditor
          accounts={accounts.data?.items ?? []}
          categories={categories.data?.items ?? []}
          onClose={() => setOverlay(null)}
          onSaved={() => setOverlay(null)}
        />
      ) : null}
    </section>
  )
}
