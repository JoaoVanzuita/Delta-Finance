import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { recurringApi, type RecurringImpact, type RecurringOccurrence } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { queryKeys } from '@/lib/query-keys'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

import { errorMessage, OPEN_STATES } from '../labels'
import { useIntentKey } from '../useIntentKey'

export interface OccurrenceActionsProps {
  readonly occurrence: RecurringOccurrence
  readonly match?: { readonly matchId: string; readonly version: number } | null
  readonly returnsToAgendaOnUndo?: boolean
  readonly onSearch?: () => void
  readonly onDone?: (impact: RecurringImpact) => void
  readonly onSourcePurged?: () => void
}

type Decision = 'SKIP' | 'REOPEN' | 'UNDO'

const CONSEQUENCES = {
  SKIP: 'Esta conta não entra nas previsões deste mês. Você pode desfazer depois.',
  UNDO_BACK: 'A previsão volta à agenda agora. Você poderá associá-la novamente.',
  UNDO_KEPT: 'O vínculo termina agora e a previsão fica no histórico.',
}

/** Pular, reabrir e desfazer: a decisão vale só ao confirmar e o estado vem do servidor. */
export function OccurrenceActions({
  occurrence,
  match,
  returnsToAgendaOnUndo = true,
  onSearch,
  onDone,
  onSourcePurged,
}: OccurrenceActionsProps) {
  const queryClient = useQueryClient()
  const intentKey = useIntentKey()
  const [confirming, setConfirming] = useState<'SKIP' | 'UNDO' | null>(null)
  const container = useRef<HTMLDivElement>(null)
  /** Estado anterior à decisão: o foco volta quando a releitura trouxer o novo. */
  const decidedFrom = useRef<RecurringOccurrence['state'] | null>(null)

  const mutation = useMutation({
    mutationFn: (decision: Decision) => {
      decidedFrom.current = occurrence.state
      if (decision === 'UNDO') {
        const target = match as NonNullable<typeof match>
        return recurringApi.undo(
          target.matchId,
          target.version,
          intentKey(`undo/${target.matchId}/${target.version}`),
        )
      }
      return recurringApi.decide(
        occurrence.id,
        decision,
        occurrence.version,
        intentKey(`${decision}/${occurrence.id}/${occurrence.version}`),
      )
    },
    onSuccess: (outcome) => {
      setConfirming(null)
      onDone?.(outcome.impact)
    },
    onError: (error) => {
      decidedFrom.current = null
      setConfirming(null)
      if (error instanceof ApiError && error.code === 'RECURRING_RECEIPT_REVOKED') {
        onSourcePurged?.()
      }
    },
    // Também após resposta perdida: a projeção é relida, nunca somada no cache.
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.recurring }),
  })

  useEffect(() => {
    if (!decidedFrom.current || decidedFrom.current === occurrence.state) return
    // O botão fica desabilitado enquanto a releitura corre.
    if (mutation.isPending) return
    const next = container.current?.querySelector('button')
    if (next) {
      next.focus()
      decidedFrom.current = null
    }
  })

  const pending = mutation.isPending
  const open = OPEN_STATES.has(occurrence.state)
  const consequence =
    confirming === 'SKIP'
      ? CONSEQUENCES.SKIP
      : returnsToAgendaOnUndo
        ? CONSEQUENCES.UNDO_BACK
        : CONSEQUENCES.UNDO_KEPT

  return (
    <div ref={container} className="space-y-3">
      {mutation.error ? <Alert variant="danger">{errorMessage(mutation.error)}</Alert> : null}
      <p role="status" className="sr-only">
        {mutation.isSuccess ? 'Alteração salva.' : ''}
      </p>
      {confirming ? (
        <div className="space-y-2">
          <p className="text-body-sm text-ink">{consequence}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={pending} onClick={() => mutation.mutate(confirming)}>
              {confirming === 'SKIP' ? 'Não pagar este mês' : 'Desfazer associação'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setConfirming(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {open && onSearch ? (
            <Button type="button" onClick={onSearch}>
              Procurar no extrato
            </Button>
          ) : null}
          {open ? (
            <Button type="button" variant="secondary" onClick={() => setConfirming('SKIP')}>
              Não pagar este mês
            </Button>
          ) : null}
          {occurrence.state === 'SKIPPED' ? (
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => mutation.mutate('REOPEN')}
            >
              Voltar a prever
            </Button>
          ) : null}
          {occurrence.state === 'MATCHED' && match ? (
            <Button type="button" variant="secondary" onClick={() => setConfirming('UNDO')}>
              Desfazer associação
            </Button>
          ) : null}
        </div>
      )}
    </div>
  )
}
