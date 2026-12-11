import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { goalsApi, type Goal, type GoalInput } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { formatPercent } from '@/lib/format'
import { invalidateGoalViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { MoneyText, ValueVisibilityProvider } from '@/features/dashboard/visibility'

import { Alert } from '@/components/ui/alert'
import { Sheet } from '@/components/ui/v2/Sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { GoalRing, ListSection } from '@/components/ui/v2'

import { formatDate } from '../format'
import { GoalDetailDrawer } from './GoalDetailDrawer'
import { GoalForm } from './GoalForm'

function messageFrom(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

/** Metas com anel de progresso; o detalhe e a edição abrem em folha lateral. */
export function GoalsSection() {
  return (
    <ValueVisibilityProvider>
      <Goals />
    </ValueVisibilityProvider>
  )
}

function Goals() {
  const queryClient = useQueryClient()
  const goalsQuery = useQuery({ queryKey: queryKeys.goals, queryFn: () => goalsApi.goals() })
  const [form, setForm] = useState<'new' | Goal | null>(null)
  const [detail, setDetail] = useState<Goal | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const save = useMutation({
    mutationFn: (input: GoalInput) =>
      form && form !== 'new' ? goalsApi.updateGoal(form.id, input) : goalsApi.createGoal(input),
    onSuccess: async () => {
      setFormError(null)
      setForm(null)
      await invalidateGoalViews(queryClient)
    },
    onError: (caught) => setFormError(messageFrom(caught, 'Não foi possível salvar a meta.')),
  })

  const all = goalsQuery.data?.items ?? []
  const archived = all.filter((goal) => goal.status === 'ARCHIVED')
  const visible = showArchived ? all : all.filter((goal) => goal.status !== 'ARCHIVED')

  return (
    <>
      <ListSection
        id="metas"
        title="Metas"
        empty="Crie uma meta para acompanhar quanto falta."
        footer={{
          add: {
            label: 'Nova meta',
            onClick: () => {
              setFormError(null)
              setForm('new')
            },
          },
          secondary:
            archived.length > 0
              ? {
                  label: showArchived ? 'Ocultar arquivadas' : `Arquivadas (${archived.length})`,
                  onClick: () => setShowArchived((current) => !current),
                  pressed: showArchived,
                }
              : undefined,
        }}
        status={
          goalsQuery.isLoading ? (
            <div role="status" aria-live="polite">
              <span className="sr-only">Carregando metas…</span>
              <Skeleton className="h-20 rounded-card" />
            </div>
          ) : goalsQuery.isError ? (
            <Alert variant="danger" title="Não foi possível carregar as metas">
              {messageFrom(goalsQuery.error, 'Tente novamente em instantes.')}
            </Alert>
          ) : undefined
        }
      >
        {visible.map((goal) => (
          <li key={goal.id}>
            <GoalRow goal={goal} onOpen={() => setDetail(goal)} />
          </li>
        ))}
      </ListSection>

      <Sheet
        open={form !== null}
        onClose={() => setForm(null)}
        title={form === 'new' || form === null ? 'Nova meta' : 'Editar meta'}
        size="lg"
        busy={save.isPending}
      >
        {formError ? (
          <Alert variant="danger" role="alert" title="Não foi possível salvar a meta">
            {formError}
          </Alert>
        ) : null}
        {form ? (
          <GoalForm
            key={form === 'new' ? 'new' : `${form.id}-${form.changedAt ?? ''}`}
            initial={form === 'new' ? undefined : form}
            pending={save.isPending}
            submitLabel={form === 'new' ? 'Criar meta' : 'Salvar meta'}
            onSubmit={(input) => save.mutate(input)}
            onCancel={() => setForm(null)}
          />
        ) : null}
      </Sheet>

      <GoalDetailDrawer
        key={`${detail?.id ?? 'none'}-${detail?.status ?? ''}-${detail?.percentage ?? ''}`}
        goal={detail}
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        onEdit={(goal) => {
          setDetail(null)
          setFormError(null)
          setForm(goal)
        }}
      />
    </>
  )
}

function GoalRow({ goal, onOpen }: { readonly goal: Goal; readonly onOpen: () => void }) {
  const available = goal.quality !== 'UNAVAILABLE'
  const percent = goal.percentage == null ? 0 : Number(goal.percentage)
  const tone = goal.behindSchedule ? 'attention' : 'income'
  let subtitle: React.ReactNode
  if (goal.status === 'DONE') {
    subtitle = 'Concluída'
  } else if (goal.behindSchedule) {
    subtitle = `Prazo venceu em ${formatDate(goal.targetDate)}`
  } else if (goal.monthlyAmount != null && goal.targetDate) {
    subtitle = (
      <>
        <MoneyText value={goal.monthlyAmount} label={`Parcela mensal de ${goal.name}`} />
        /mês até {formatDate(goal.targetDate)}
      </>
    )
  } else {
    subtitle = (
      <>
        <MoneyText value={goal.currentValue} label={`Guardado de ${goal.name}`} /> de{' '}
        <MoneyText value={goal.targetAmount} label={`Alvo de ${goal.name}`} />
      </>
    )
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${goal.name}, abrir detalhes`}
      className="flex min-h-11 w-full items-center gap-3.5 px-4 py-3 text-left hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
    >
      <GoalRing percent={available ? percent : 0} label={goal.name} tone={tone} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-copy text-ink">{goal.name}</span>
        <span
          className={`numeric truncate text-secondary ${goal.behindSchedule ? 'text-attention' : 'text-ink-muted'}`}
        >
          {subtitle}
        </span>
      </span>
      <span className="numeric text-copy font-semibold text-ink">
        {available ? formatPercent(goal.percentage) : '—'}
      </span>
    </button>
  )
}
