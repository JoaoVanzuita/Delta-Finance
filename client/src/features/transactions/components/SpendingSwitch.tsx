import { useMutation, useQueryClient } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/v2'
import { transactionsApi, type Transaction, type TransactionAnalysisInput } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { canBeOwnTransfer } from '@/features/transactions/extrato'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

/**
 * Chave "Conta nos gastos" (027, Q2): uma ação só, via `PUT /transactions/{id}/analysis`.
 * Desligar retira o lançamento das análises; "É entre minhas contas" registra a transferência
 * própria, com a contraparte quando existe. Extrato, saldo e fatura não mudam.
 */
export function SpendingSwitch({
  transaction,
  counts,
  onDone,
}: {
  readonly transaction: Transaction
  readonly counts: boolean
  readonly onDone?: () => void
}) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (input: TransactionAnalysisInput) =>
      transactionsApi.setAnalysis(transaction.id, input),
    onSuccess: async () => {
      await invalidateTransactionViews(queryClient)
      await queryClient.invalidateQueries({ queryKey: queryKeys.transactionDetail(transaction.id) })
      onDone?.()
    },
  })
  const ownTransfer = canBeOwnTransfer(transaction) && transaction.reconciliationState !== 'MATCHED'

  return (
    <div className="space-y-1">
      <Switch
        label="Conta nos gastos"
        description={
          counts
            ? undefined
            : 'Fora dos gastos e do resultado. Extrato, saldo e fatura continuam iguais.'
        }
        checked={counts}
        disabled={mutation.isPending}
        onCheckedChange={(next) => mutation.mutate({ counts: next })}
      />
      {ownTransfer ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11"
          disabled={mutation.isPending}
          onClick={() =>
            mutation.mutate({
              counts: false,
              ownTransfer: transaction.counterpartTransactionId
                ? { counterpartId: transaction.counterpartTransactionId }
                : {},
            })
          }
        >
          É entre minhas contas
        </Button>
      ) : null}
      {mutation.error ? (
        <p role="alert" className="text-secondary text-danger">
          {mutation.error instanceof ApiError
            ? mutation.error.message
            : 'Não foi possível salvar. Tente novamente.'}
        </p>
      ) : null}
    </div>
  )
}
