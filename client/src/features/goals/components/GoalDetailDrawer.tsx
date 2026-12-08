import { goalsApi, type Goal } from '@/lib/api/finance'
import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { ApiError } from '@/lib/api/problem'
import { invalidateGoalViews } from '@/lib/invalidation'
import { formatPercent } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'
import { MoneyText } from '@/features/dashboard/visibility'

import {
  MIGRATION_NOTICE_MESSAGES,
  QUALITY_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
  formatDate,
  formatMonth,
} from '../format'

export function GoalDetailDrawer({
  goal,
  open,
  onClose,
  onEdit,
}: {
  readonly goal: Goal | null
  readonly open: boolean
  readonly onClose: () => void
  readonly onEdit: (goal: Goal) => void
}) {
  const queryClient = useQueryClient()
  const [current, setCurrent] = useState<Goal | null>(goal)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const progressQuery = useQuery({
    queryKey: queryKeys.goalProgress(current?.id ?? ''),
    queryFn: () => goalsApi.goalProgress(current?.id ?? ''),
    enabled: Boolean(current?.id) && open,
  })

  const statusMutation = useMutation({
    mutationFn: (status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED') =>
      goalsApi.updateGoalStatus(current?.id ?? '', status),
    onSuccess: async (updated) => {
      setCurrent(updated)
      setError(null)
      await invalidateGoalViews(queryClient)
    },
    onError: (caught) => {
      setError(
        caught instanceof ApiError ? caught.message : 'Não foi possível alterar o estado da meta.',
      )
    },
  })

  const acknowledgeMutation = useMutation({
    mutationFn: () => goalsApi.acknowledgeGoalMigrationNotice(current?.id ?? ''),
    onSuccess: async () => {
      if (current) {
        setCurrent({ ...current, migrationNotice: null })
      }
      setError(null)
      await invalidateGoalViews(queryClient)
    },
    onError: (caught) => {
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Não foi possível confirmar a leitura da conversão.',
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => goalsApi.deleteGoal(current?.id ?? ''),
    onSuccess: async () => {
      setConfirmingDelete(false)
      await invalidateGoalViews(queryClient)
      onClose()
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível excluir a meta.')
    },
  })

  if (!current) {
    return (
      <Drawer open={open} onClose={onClose} title="Detalhes da meta">
        {null}
      </Drawer>
    )
  }

  const percentage =
    current.percentage == null ? null : Math.min(100, Math.max(0, Number(current.percentage)))
  const available = current.quality !== 'UNAVAILABLE'
  const frozen = current.status === 'PAUSED' || current.status === 'ARCHIVED'
  const busy = statusMutation.isPending || deleteMutation.isPending || acknowledgeMutation.isPending
  const series = progressQuery.data

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={current.name}
      width="lg"
      busy={busy}
      bodyClassName="space-y-5"
      footer={
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Fechar
          </Button>
          <div className="flex flex-wrap gap-2">
            {frozen ? (
              <Button type="button" onClick={() => statusMutation.mutate('ACTIVE')} disabled={busy}>
                Reativar
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => statusMutation.mutate('PAUSED')}
                  disabled={busy}
                >
                  Pausar
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => statusMutation.mutate('ARCHIVED')}
                  disabled={busy}
                >
                  Arquivar
                </Button>
              </>
            )}
            <Button type="button" onClick={() => onEdit(current)} disabled={busy}>
              Editar meta
            </Button>
          </div>
        </div>
      }
    >
      {error ? (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      ) : null}

      {current.migrationNotice ? (
        <Alert variant="warning" title="Como esta meta passou a funcionar">
          <p>
            {MIGRATION_NOTICE_MESSAGES[current.migrationNotice.reason] ??
              'O progresso anterior foi preservado como valor manual.'}
          </p>
          <Button
            type="button"
            className="mt-3"
            loading={acknowledgeMutation.isPending}
            loadingLabel="Confirmando…"
            onClick={() => acknowledgeMutation.mutate()}
          >
            Entendi
          </Button>
        </Alert>
      ) : null}

      {current.status === 'CHANGED' ? (
        <Alert variant="warning" title="Meta alterada">
          <p>Confirme a leitura para voltar a acompanhar esta meta normalmente.</p>
          <Button type="button" className="mt-3" onClick={() => statusMutation.mutate('ACTIVE')}>
            Entendi a alteração
          </Button>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-body-sm text-ink-muted">
            {SOURCE_LABELS[current.sourceType ?? 'MANUAL'] ?? current.sourceType} ·{' '}
            {current.sourceLabel} · Prazo: {formatDate(current.targetDate)}
          </p>
          <p className="text-caption text-ink-muted">
            {QUALITY_LABELS[current.quality] ?? current.quality}
            {current.referenceDate ? ` · referência ${formatDate(current.referenceDate)}` : ''}
          </p>
        </div>
        <Badge
          variant={
            current.status === 'ACTIVE'
              ? 'income'
              : current.status === 'OVERDUE' || current.status === 'CHANGED'
                ? 'warning'
                : 'neutral'
          }
        >
          {STATUS_LABELS[current.status] ?? current.status}
        </Badge>
      </div>

      <div className="space-y-2">
        <div
          role="progressbar"
          aria-label={`Progresso de ${current.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percentage ?? 0}
          aria-valuetext={available ? undefined : 'Progresso indisponível'}
          className="h-3 overflow-hidden rounded-pill bg-surface-muted"
        >
          <div
            className="h-full rounded-pill bg-primary"
            style={{ width: `${percentage ?? 0}%` }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-caption text-ink-muted">
          <span>
            {available
              ? `${formatPercent(current.percentage)} concluído`
              : 'Progresso indisponível'}
          </span>
          {current.monthlyAmount != null ? (
            <span>
              <MoneyText value={current.monthlyAmount} label="Parcela mensal" /> por mês até o prazo
            </span>
          ) : null}
        </div>
      </div>

      {available ? (
        <dl className="grid grid-cols-2 gap-3 rounded-card border border-line bg-surface-muted p-4 text-body-sm sm:grid-cols-3">
          <Value label="Guardado" value={current.currentValue} />
          <Value label="Alvo" value={current.targetAmount} />
          <Value label="Falta" value={current.remainingAmount} />
        </dl>
      ) : (
        <Alert variant="info" title="Progresso indisponível">
          A fonte não tem valor confiável agora. A meta e seu histórico continuam acessíveis.
        </Alert>
      )}

      {current.negativeBalance ? (
        <Alert variant="warning" title="Fonte com saldo negativo">
          O saldo observado está abaixo de zero; o valor guardado mostrado é zero.
        </Alert>
      ) : null}

      {current.sourceType === 'MANUAL' && current.manualAmount != null ? (
        <p className="text-body-sm text-ink-muted">
          Quantia informada: <MoneyText value={current.manualAmount} label="Quantia manual" />.
          Nenhum lançamento foi criado.
        </p>
      ) : null}

      <section className="space-y-2">
        <h3 className="text-body-sm font-semibold text-ink">Evolução mensal da fonte</h3>
        {progressQuery.isPending ? (
          <p className="text-caption text-ink-muted">Carregando evolução…</p>
        ) : progressQuery.isError ? (
          <p className="text-caption text-expense">Não foi possível carregar a evolução.</p>
        ) : series?.basis === 'MANUAL' ? (
          <p className="text-caption text-ink-muted">
            Metas com valor manual não têm histórico patrimonial mensal. O valor informado é o valor
            atual desta meta.
          </p>
        ) : !series || series.items.length === 0 ? (
          <p className="text-caption text-ink-muted">
            Nenhum mês fechado desde o início deste vínculo.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-card border border-line">
            <table className="w-full text-left text-caption">
              <caption className="sr-only">Observações mensais da fonte desta meta</caption>
              <thead className="bg-surface-muted text-ink-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">
                    Mês
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Captura
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Referência
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {series.items.map((point) => (
                  <tr key={point.month}>
                    <th scope="row" className="px-3 py-2 font-medium text-ink">
                      {formatMonth(point.month)}
                    </th>
                    <td className="px-3 py-2 text-ink-muted">
                      {point.capturedOn ? formatDate(point.capturedOn) : '—'}
                    </td>
                    <td className="px-3 py-2 text-ink-muted">
                      {point.referenceDate ? formatDate(point.referenceDate) : 'Sem observação'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {point.currentValue != null ? (
                        <MoneyText value={point.currentValue} label={`Valor de ${point.month}`} />
                      ) : (
                        <span className="text-ink-muted">Sem observação</span>
                      )}
                      {point.quality === 'STALE' ? (
                        <span className="ml-2 text-warning">desatualizado</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-card border border-expense/30 bg-expense-soft p-4">
        <h3 className="text-body-sm font-semibold text-ink">Excluir meta</h3>
        <p className="text-caption text-ink-muted">
          Remove esta meta e libera a fonte. Nenhuma movimentação financeira é desfeita.
        </p>
        {confirmingDelete ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="danger"
              loading={deleteMutation.isPending}
              loadingLabel="Excluindo…"
              onClick={() => deleteMutation.mutate()}
            >
              Confirmar exclusão
            </Button>
            <Button type="button" variant="secondary" onClick={() => setConfirmingDelete(false)}>
              Cancelar
            </Button>
          </div>
        ) : (
          <Button type="button" variant="ghost" onClick={() => setConfirmingDelete(true)}>
            Excluir meta
          </Button>
        )}
      </section>
    </Drawer>
  )
}

function Value({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-caption text-ink-muted">{label}</dt>
      <dd className="numeric mt-0.5 text-body-sm font-semibold text-ink">
        <MoneyText value={value} label={label} fallback="—" />
      </dd>
    </div>
  )
}
