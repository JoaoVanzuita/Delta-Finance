import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { recurringApi, type RecurringLifecycleAction, type RecurringRule } from '@/lib/api/finance'
import { queryKeys } from '@/lib/query-keys'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'

import { errorMessage } from '../labels'
import { useIntentKey } from '../useIntentKey'

const CONFIRMATIONS = {
  PAUSE: {
    label: 'Pausar regra',
    text: 'As previsões abertas de hoje em diante saem da agenda. Você pode retomar a regra depois.',
  },
  END: {
    label: 'Encerrar regra',
    text: 'As previsões abertas de hoje em diante saem da agenda e o histórico continua disponível. O encerramento é imediato e definitivo.',
  },
}

/** Ações de ciclo oferecidas pelo servidor para o estado atual. */
export function RuleLifecycle({ rule }: { readonly rule: RecurringRule }) {
  const queryClient = useQueryClient()
  const intentKey = useIntentKey()
  const [confirming, setConfirming] = useState<'PAUSE' | 'END' | null>(null)
  const container = useRef<HTMLDivElement>(null)
  /** Estado anterior à decisão: o foco volta quando a releitura trouxer o novo. */
  const decidedFrom = useRef<RecurringRule['state'] | null>(null)
  const mutation = useMutation({
    mutationFn: (action: RecurringLifecycleAction) => {
      decidedFrom.current = rule.state
      return recurringApi.lifecycle(
        rule.id,
        action,
        rule.version,
        intentKey(`${action}/${rule.id}/${rule.version}`),
      )
    },
    onSuccess: () => setConfirming(null),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.recurring }),
  })
  useEffect(() => {
    if (!decidedFrom.current || decidedFrom.current === rule.state || confirming) return
    if (mutation.isPending) return
    // Encerrada não oferece ações de ciclo: o foco vai para a próxima ação do registro.
    const next =
      container.current?.querySelector('button') ??
      container.current?.parentElement?.querySelector('button')
    next?.focus()
    decidedFrom.current = null
  })
  const error = mutation.error ? (
    <Alert variant="danger">{errorMessage(mutation.error)}</Alert>
  ) : null

  return (
    <div ref={container} className="contents">
      <p role="status" className="sr-only">
        {mutation.isSuccess ? 'Alteração salva.' : ''}
      </p>
      {rule.actions.includes('PAUSE') ? (
        <Button type="button" variant="secondary" onClick={() => setConfirming('PAUSE')}>
          Pausar regra
        </Button>
      ) : null}
      {rule.actions.includes('RESUME') ? (
        <Button
          type="button"
          variant="secondary"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate('RESUME')}
        >
          Retomar regra
        </Button>
      ) : null}
      {rule.actions.includes('END') ? (
        <Button type="button" variant="secondary" onClick={() => setConfirming('END')}>
          Encerrar regra
        </Button>
      ) : null}
      {confirming ? (
        <Dialog
          open
          onClose={() => setConfirming(null)}
          busy={mutation.isPending}
          title={CONFIRMATIONS[confirming].label}
          description={CONFIRMATIONS[confirming].text}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setConfirming(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate(confirming)}
              >
                {CONFIRMATIONS[confirming].label}
              </Button>
            </>
          }
        >
          {error}
        </Dialog>
      ) : (
        error
      )}
    </div>
  )
}
