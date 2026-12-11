import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useState } from 'react'

import {
  accountsApi,
  categoriesApi,
  recurringApi,
  type RecurringOccurrence,
} from '@/lib/api/finance'
import { queryKeys } from '@/lib/query-keys'

import { ListRow, ListSection, Money } from '@/components/ui/v2'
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
  const missing = counted
    .filter((occurrence) => occurrence.status !== 'PAID' && occurrence.amount != null)
    .reduce((sum, occurrence) => sum + Math.round(Number(occurrence.amount) * 100), 0)
  const noRules = rules.isSuccess && (rules.data?.items.length ?? 0) === 0
  const error = agenda.error ?? rules.error

  function sourcePurged() {
    setOverlay(null)
    setPurged(true)
    queryClient.removeQueries({ queryKey: queryKeys.recurring })
  }

  return (
    <>
      {purged ? <Alert variant="warning">{SOURCE_PURGED}</Alert> : null}
      <ListSection
        id="contas-fixas"
        title="Contas fixas"
        subtitle={
          counted.length > 0
            ? `${paid} de ${counted.length} ${counted.length === 1 ? 'paga' : 'pagas'}`
            : undefined
        }
        total={
          missing > 0 ? (
            <>
              Falta <Money value={(missing / 100).toFixed(2)} />
            </>
          ) : undefined
        }
        empty={
          noRules
            ? 'Cadastre contas que se repetem para acompanhar o que falta pagar.'
            : 'Nenhuma conta fixa neste mês.'
        }
        footer={{
          add: { label: 'Nova conta fixa', onClick: () => setOverlay({ kind: 'editor' }) },
          secondary: noRules ? undefined : { label: 'Gerenciar', href: '/recurring' },
        }}
        status={
          error ? (
            <AgendaFeedback
              error={error}
              onRetry={() => {
                void agenda.refetch()
                void rules.refetch()
              }}
            />
          ) : agenda.isPending || rules.isPending ? (
            <AgendaFeedback loading />
          ) : undefined
        }
      >
        {items.map((occurrence) => {
          const done = occurrence.status === 'PAID' || occurrence.skipped
          const day = dayOf(occurrence.expectedOn)
          const overdue = occurrence.status === 'OVERDUE' && !occurrence.skipped
          const subtitle = occurrence.skipped
            ? 'Não pagar este mês'
            : occurrence.status === 'PAID'
              ? 'Paga'
              : overdue
                ? `Venceu dia ${day}`
                : `Vence dia ${day}`
          return (
            <ListRow
              key={occurrence.id}
              icon={<StatusMark occurrence={occurrence} />}
              title={occurrence.name}
              subtitle={overdue ? <span className="text-danger">{subtitle}</span> : subtitle}
              ariaLabel={`${occurrence.name}, ${subtitle.toLowerCase()}`}
              muted={done}
              onClick={() => setOverlay({ kind: 'detail', id: occurrence.id })}
              value={
                occurrence.amount == null ? (
                  <span className="text-secondary text-ink-muted">Em aberto</span>
                ) : (
                  <Money value={occurrence.amount} bare tone={done ? 'muted' : 'ink'} />
                )
              }
            />
          )
        })}
      </ListSection>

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
    </>
  )
}
