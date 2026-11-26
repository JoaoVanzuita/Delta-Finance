import { categoriesApi, transactionsApi, type Transaction } from '@/lib/api/finance'
import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { ApiError } from '@/lib/api/problem'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

/**
 * Edição rápida de categoria, sem sair da transação.
 *
 * <p>Salvar ou limpar grava `USER_OVERRIDE` no backend e invalida lista/detalhe/histórico. Nunca
 * mostra sucesso antes da persistência. Alvos de toque de 44 px e foco/teclado preservados.
 */
export function CategoryQuickEdit({
  transaction,
  onSaved,
}: {
  readonly transaction: Transaction
  readonly onSaved?: (transaction: Transaction) => void
}) {
  const queryClient = useQueryClient()
  const [value, setValue] = useState(transaction.categoryId ?? '')
  const [error, setError] = useState<string | null>(null)
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const update = useMutation({
    mutationFn: () =>
      value
        ? transactionsApi.correctTransaction(transaction.id, { categoryId: value })
        : transactionsApi.correctTransaction(transaction.id, { clearCategory: true }),
    onSuccess: async (updated) => {
      await invalidateTransactionViews(queryClient)
      setError(null)
      onSaved?.(updated)
    },
    onError: (caught) => {
      setError(
        caught instanceof ApiError ? caught.message : 'Não foi possível alterar a categoria.',
      )
    },
  })
  const unchanged = value === (transaction.categoryId ?? '')
  const activeCategories = (categoriesQuery.data?.items ?? []).filter((category) => category.active)

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (unchanged) {
          setError('Escolha uma categoria diferente ou limpe a categoria atual.')
          return
        }
        update.mutate()
      }}
    >
      <Field id={`quick-category-${transaction.id}`} label="Categoria">
        <Select
          id={`quick-category-${transaction.id}`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        >
          <option value="">Sem categoria</option>
          {activeCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
      </Field>
      {error ? (
        <p role="alert" className="text-caption text-expense">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="secondary"
          loading={update.isPending}
          loadingLabel="Salvando…"
          disabled={categoriesQuery.isLoading}
        >
          Salvar categoria
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setValue('')
            setError(null)
          }}
          disabled={update.isPending}
        >
          Limpar seleção
        </Button>
      </div>
    </form>
  )
}
