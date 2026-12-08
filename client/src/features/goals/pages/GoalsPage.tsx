import { goalsApi, type Goal, type GoalInput } from '@/lib/api/finance'
import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Plus, Target } from 'lucide-react'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/lib/api/problem'
import { formatPercent } from '@/lib/format'
import { invalidateGoalViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { MoneyText, ValueVisibilityProvider } from '@/features/dashboard/visibility'

import { GoalDetailDrawer } from '../components/GoalDetailDrawer'
import { GoalForm } from '../components/GoalForm'
import { QUALITY_LABELS, SOURCE_LABELS, STATUS_LABELS, formatDate } from '../format'

function messageFrom(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

/**
 * Metas financeiras: listagem enxuta e detalhes em drawer.
 * Nenhuma ação movimenta dinheiro ou altera saldos.
 */
export function GoalsPage() {
  return (
    <ValueVisibilityProvider>
      <GoalsContent />
    </ValueVisibilityProvider>
  )
}

function GoalsContent() {
  const queryClient = useQueryClient()
  const goalsQuery = useQuery({ queryKey: queryKeys.goals, queryFn: () => goalsApi.goals() })
  const [form, setForm] = useState<'new' | Goal | null>(null)
  const [detail, setDetail] = useState<Goal | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: (input: GoalInput) =>
      form && form !== 'new' ? goalsApi.updateGoal(form.id, input) : goalsApi.createGoal(input),
    onSuccess: async () => {
      setFormError(null)
      setMessage(form === 'new' ? 'Meta criada.' : 'Meta atualizada.')
      setForm(null)
      await invalidateGoalViews(queryClient)
    },
    onError: (caught) => {
      setMessage(null)
      setFormError(messageFrom(caught, 'Não foi possível salvar a meta.'))
    },
  })

  const goals = goalsQuery.data?.items ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Metas"
        actions={
          <Button
            type="button"
            onClick={() => {
              setFormError(null)
              setForm('new')
            }}
            leadingIcon={<Plus className="size-4" />}
          >
            Nova meta
          </Button>
        }
      />

      {message ? (
        <Alert variant="success" role="status">
          {message}
        </Alert>
      ) : null}

      {goalsQuery.isLoading ? (
        <div className="space-y-3" role="status" aria-live="polite">
          <span className="sr-only">Carregando metas…</span>
          <Skeleton className="h-40 rounded-card" />
          <Skeleton className="h-40 rounded-card" />
        </div>
      ) : null}
      {goalsQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar as metas">
          {messageFrom(goalsQuery.error, 'Tente novamente em instantes.')}
        </Alert>
      ) : null}
      {goalsQuery.isSuccess && goals.length === 0 ? (
        <EmptyState
          icon={<Target className="size-5" />}
          title="Nenhuma meta registrada"
          description="Crie a primeira meta para acompanhar alvo, progresso e prazo."
          action={
            <Button type="button" onClick={() => setForm('new')}>
              Criar meta
            </Button>
          }
        />
      ) : null}

      {goals.length > 0 ? (
        <section aria-label="Metas" className="space-y-3">
          <ul className="grid gap-3 md:grid-cols-2">
            {goals.map((goal) => (
              <li key={goal.id}>
                <GoalCard goal={goal} onOpen={() => setDetail(goal)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Drawer
        open={form !== null}
        onClose={() => setForm(null)}
        title={form === 'new' || form === null ? 'Nova meta' : 'Editar meta'}
        width="lg"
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
      </Drawer>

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
    </div>
  )
}

function GoalCard({ goal, onOpen }: { readonly goal: Goal; readonly onOpen: () => void }) {
  const percentage =
    goal.percentage == null ? null : Math.min(100, Math.max(0, Number(goal.percentage)))
  const available = goal.quality !== 'UNAVAILABLE'

  return (
    <article
      aria-labelledby={`goal-${goal.id}-heading`}
      className="flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`goal-${goal.id}-heading`} className="truncate text-body font-semibold text-ink">
            {goal.name}
          </h3>
          <p className="mt-0.5 text-caption text-ink-muted">
            {SOURCE_LABELS[goal.sourceType ?? 'MANUAL'] ?? goal.sourceType}
            {goal.sourceLabel ? ` · ${goal.sourceLabel}` : ''} · prazo {formatDate(goal.targetDate)}
          </p>
        </div>
        <Badge
          variant={
            goal.status === 'ACTIVE'
              ? 'income'
              : goal.status === 'OVERDUE' || goal.status === 'CHANGED'
                ? 'warning'
                : 'neutral'
          }
        >
          {STATUS_LABELS[goal.status] ?? goal.status}
        </Badge>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 text-caption text-ink-muted">
          <span>{QUALITY_LABELS[goal.quality] ?? goal.quality}</span>
          <span className="numeric font-semibold text-ink">
            {available ? formatPercent(goal.percentage) : '—'}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={`Progresso de ${goal.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percentage ?? 0}
          aria-valuetext={available ? undefined : 'Progresso indisponível'}
          className="h-2.5 overflow-hidden rounded-pill bg-surface-muted"
        >
          <div
            className="h-full rounded-pill bg-primary"
            style={{ width: `${percentage ?? 0}%` }}
          />
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2 text-caption">
        <div>
          <dt className="text-ink-muted">Alvo</dt>
          <dd className="numeric mt-0.5 font-semibold text-ink">
            <MoneyText value={goal.targetAmount} label={`Alvo de ${goal.name}`} />
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Guardado</dt>
          <dd className="numeric mt-0.5 font-semibold text-ink">
            <MoneyText value={goal.currentValue} label={`Guardado de ${goal.name}`} />
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Falta</dt>
          <dd className="numeric mt-0.5 font-semibold text-ink">
            <MoneyText value={goal.remainingAmount} label={`Restante de ${goal.name}`} />
          </dd>
        </div>
      </dl>

      {goal.negativeBalance ? (
        <p className="text-caption text-warning">A fonte está com saldo negativo.</p>
      ) : null}
      {goal.monthlyAmount != null ? (
        <p className="text-caption text-ink-muted">
          <MoneyText value={goal.monthlyAmount} label={`Parcela mensal de ${goal.name}`} /> por mês
          até o prazo.
        </p>
      ) : null}
      {goal.migrationNotice ? (
        <p className="text-caption text-warning">Há uma conversão para revisar no detalhe.</p>
      ) : null}

      <button
        type="button"
        onClick={onOpen}
        className="mt-auto inline-flex min-h-11 items-center justify-between rounded-control border border-line bg-surface px-3 text-body-sm font-semibold text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        Ver detalhes
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
    </article>
  )
}
