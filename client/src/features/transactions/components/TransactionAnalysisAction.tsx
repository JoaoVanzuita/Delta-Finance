import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { transactionsApi, type Transaction } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { cn } from '@/lib/cn'

/**
 * Alterna a participação de uma transação nas análises.
 *
 * <p>A escolha é reversível e não altera o extrato, o saldo nem a fatura. A tela relê as fontes
 * depois do sucesso; durante a gravação o botão fica ocupado e o erro é anunciado.
 */
export function TransactionAnalysisAction({
  transaction,
  className,
  onDone,
}: {
  readonly transaction: Transaction
  readonly className?: string
  readonly onDone?: () => void
}) {
  const queryClient = useQueryClient()
  const nextExcluded = !transaction.excludedFromAnalysis
  const mutation = useMutation({
    mutationFn: () =>
      transactionsApi.correctTransaction(transaction.id, {
        excludedFromAnalysis: nextExcluded,
      }),
    onSuccess: async () => {
      await invalidateTransactionViews(queryClient)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.transactionDetail(transaction.id) }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.transactionCategoryHistory(transaction.id),
        }),
      ])
      onDone?.()
    },
  })

  return (
    <div className={cn('space-y-2', className)}>
      <Button
        type="button"
        variant="secondary"
        className="min-h-11 w-full justify-start"
        loading={mutation.isPending}
        loadingLabel="Salvando…"
        leadingIcon={
          nextExcluded ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )
        }
        onClick={() => mutation.mutate()}
      >
        {nextExcluded ? 'Ignorar nas análises' : 'Incluir nas análises'}
      </Button>
      {mutation.error ? (
        <p role="alert" className="text-caption text-expense">
          {mutation.error instanceof ApiError
            ? mutation.error.message
            : 'Não foi possível salvar a escolha. Tente novamente.'}
        </p>
      ) : null}
    </div>
  )
}
