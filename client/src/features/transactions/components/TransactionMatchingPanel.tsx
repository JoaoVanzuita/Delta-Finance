import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { Transaction } from '@/lib/api/finance'
import { reconciliationApi } from '@/lib/api/domains/reconciliation'
import { transactionsApi } from '@/lib/api/domains/transactions'
import { ApiError } from '@/lib/api/problem'
import { formatDate, formatMoney } from '@/lib/format'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { cn } from '@/lib/cn'

const KIND_LABELS: Record<string, string> = {
  TRANSFER: 'Entre suas contas',
  CARD_PAYMENT: 'Pagamento de fatura',
  RECURRING: 'Conta fixa',
}

/**
 * Decisão de movimento interno no detalhe.
 *
 * <p>Oferece desfazer, confirmação/rejeição da sugestão, escolha de contraparte e a categoria
 * Transferências para carteira não conectada. Nenhum valor é recalculado no cliente.
 */
export function TransactionMatchingPanel({
  transaction,
  onChanged,
}: {
  readonly transaction: Transaction
  readonly onChanged?: () => void
}) {
  const queryClient = useQueryClient()
  const [choosing, setChoosing] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const matching = transaction.matching
  const actions = matching?.actions ?? []
  const candidatesQuery = useQuery({
    queryKey: queryKeys.transferCandidates(transaction.id),
    queryFn: () => transactionsApi.transferCandidates(transaction.id),
    enabled: choosing,
  })

  async function refresh() {
    await invalidateTransactionViews(queryClient)
    await queryClient.invalidateQueries({ queryKey: queryKeys.transactionDetail(transaction.id) })
    onChanged?.()
  }

  const undo = useMutation({
    mutationFn: () => reconciliationApi.undoMatch(matching?.matchId as string),
    onSuccess: refresh,
  })
  const confirm = useMutation({
    mutationFn: (matchId?: string) =>
      reconciliationApi.confirmMatch(matchId ?? (matching?.matchId as string)),
    onSuccess: refresh,
  })
  const reject = useMutation({
    mutationFn: () => reconciliationApi.rejectMatch(matching?.matchId as string),
    onSuccess: refresh,
  })
  const manual = useMutation({
    mutationFn: (counterpart?: string) =>
      transactionsApi.setAnalysis(transaction.id, {
        counts: false,
        ownTransfer: counterpart ? { counterpartId: counterpart } : {},
      }),
    onSuccess: refresh,
  })

  const error = undo.error ?? confirm.error ?? reject.error ?? manual.error
  const busy = undo.isPending || confirm.isPending || reject.isPending || manual.isPending
  const candidates = candidatesQuery.data?.items ?? []

  if (!matching && !choosing) {
    return (
      <section className="rounded-card border border-line bg-surface-muted p-4">
        <h4 className="text-copy font-semibold text-ink">Movimento interno</h4>
        <p className="mt-1 text-secondary text-ink-muted">
          {transaction.categorySource === 'USER_OVERRIDE' && transaction.type === 'TRANSFER'
            ? 'Classificada como transferência por você.'
            : 'Marque se este lançamento é uma transferência entre suas contas.'}
        </p>
        <Button
          type="button"
          variant="secondary"
          className="mt-3 min-h-11"
          onClick={() => setChoosing(true)}
        >
          É transferência minha
        </Button>
      </section>
    )
  }

  return (
    <section className="rounded-card border border-line bg-surface-muted p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-copy font-semibold text-ink">
          {matching ? (KIND_LABELS[matching.kind] ?? 'Movimento interno') : 'É transferência minha'}
        </h4>
        {matching?.origin ? (
          <span className="text-secondary font-medium text-ink-muted">
            {matching.origin === 'AUTO' ? 'Reconhecida automaticamente' : 'Decisão sua'}
          </span>
        ) : null}
      </div>

      {error ? (
        <Alert variant="danger" title="Não foi possível concluir" className="mt-3">
          <p>{error instanceof ApiError ? error.message : 'Tente novamente.'}</p>
        </Alert>
      ) : null}

      {actions.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {actions.includes('UNDO') ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              disabled={busy}
              onClick={() => undo.mutate()}
            >
              Não é
            </Button>
          ) : null}
          {actions.includes('CONFIRM') ? (
            <Button
              type="button"
              variant="primary"
              className="min-h-11"
              disabled={busy}
              onClick={() => confirm.mutate()}
            >
              Confirmar
            </Button>
          ) : null}
          {actions.includes('REJECT') ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              disabled={busy}
              onClick={() => reject.mutate()}
            >
              Não é
            </Button>
          ) : null}
        </div>
      ) : null}

      {choosing ? (
        <div className="mt-4 space-y-3">
          {candidatesQuery.isLoading ? (
            <p className="text-secondary text-ink-muted">Carregando contrapartes…</p>
          ) : null}
          {candidatesQuery.isError ? (
            <Alert variant="danger" title="Não foi possível carregar as contrapartes">
              <p>
                {candidatesQuery.error instanceof ApiError
                  ? candidatesQuery.error.message
                  : 'Tente novamente.'}
              </p>
              <Button
                type="button"
                variant="secondary"
                className="mt-2 min-h-11"
                onClick={() => void candidatesQuery.refetch()}
              >
                Tentar novamente
              </Button>
            </Alert>
          ) : null}
          {!candidatesQuery.isLoading && candidates.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="text-secondary font-semibold text-ink-muted">
                Escolha a outra ponta
              </legend>
              {candidates.map((candidate) => {
                const id = candidate.transactionId ?? candidate.invoiceId ?? ''
                return (
                  <label
                    key={`${candidate.kind}-${id}`}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3 py-2 text-copy',
                      selected === id
                        ? 'border-primary bg-primary-soft'
                        : 'border-line bg-surface hover:bg-surface-muted',
                    )}
                  >
                    <input
                      type="radio"
                      name="transfer-counterpart"
                      value={id}
                      checked={selected === id}
                      onChange={() => setSelected(id)}
                      className="size-4"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">
                        {candidate.accountName ?? KIND_LABELS[candidate.kind ?? ''] ?? 'Conta'}
                      </span>
                      <span className="text-secondary text-ink-muted">
                        {candidate.date ? formatDate(candidate.date) : ''}
                        {candidate.amount
                          ? ` · ${formatMoney(candidate.amount, candidate.currency ?? 'BRL')}`
                          : ''}
                      </span>
                    </span>
                  </label>
                )
              })}
              <Button
                type="button"
                variant="primary"
                className="min-h-11"
                disabled={!selected || busy}
                onClick={() => {
                  const option = candidates.find(
                    (candidate) => (candidate.transactionId ?? candidate.invoiceId) === selected,
                  )
                  if (option?.transactionId) {
                    manual.mutate(option.transactionId)
                  } else if (option?.invoiceId && option.matchId) {
                    confirm.mutate(option.matchId ?? undefined)
                  }
                }}
              >
                Confirmar movimento
              </Button>
            </fieldset>
          ) : null}
          {!candidatesQuery.isLoading && candidates.length === 0 ? (
            <p className="text-secondary text-ink-muted">
              Nenhuma contraparte encontrada. Use a opção abaixo se a outra conta não está no Delta.
            </p>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            className="min-h-11"
            disabled={busy}
            onClick={() => manual.mutate(undefined)}
          >
            A outra conta não está conectada
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            onClick={() => setChoosing(false)}
          >
            Fechar escolha
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          className="mt-3 min-h-11"
          onClick={() => setChoosing(true)}
        >
          É transferência minha
        </Button>
      )}
    </section>
  )
}
