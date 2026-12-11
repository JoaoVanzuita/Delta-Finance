import { categoriesApi, transactionsApi, type Transaction } from '@/lib/api/finance'
import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { categorizationApi } from '@/lib/api/domains/categorization'
import { ApiError } from '@/lib/api/problem'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

/** Trecho utilizável da descrição para virar regra; vazio quando não há texto suficiente. */
function usableExcerpt(description: string | null | undefined): string | null {
  const trimmed = (description ?? '').trim()
  if (trimmed.length < 3) return null
  return trimmed.slice(0, 120)
}

/**
 * Transferência e pagamento de fatura são movimentos internos: criar regra a partir deles levaria
 * a regra para lançamentos de outra natureza.
 */
function isExcludedFromRule(transaction: Transaction): boolean {
  if (transaction.type === 'TRANSFER') return true
  return (transaction.categoryName ?? '').toLowerCase().includes('fatura')
}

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
  const [offer, setOffer] = useState<{ categoryId: string; matcherValue: string } | null>(null)
  const [ruleNotice, setRuleNotice] = useState<string | null>(null)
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
      setRuleNotice(null)
      // A oferta nasce do que o titular acabou de escolher e da descrição do lançamento; o
      // retorno do servidor é um recorte e não carrega a natureza do movimento.
      const excerpt = usableExcerpt(transaction.description)
      setOffer(
        value && excerpt && !isExcludedFromRule(transaction)
          ? { categoryId: value, matcherValue: excerpt }
          : null,
      )
      onSaved?.(updated)
    },
    onError: (caught) => {
      setError(
        caught instanceof ApiError ? caught.message : 'Não foi possível alterar a categoria.',
      )
    },
  })
  // Regras existentes decidem se a oferta aparece: regra equivalente já cobre o mesmo trecho.
  const rulesQuery = useQuery({
    queryKey: queryKeys.categorizationRules,
    queryFn: categorizationApi.rules,
    enabled: offer !== null,
  })
  const createRule = useMutation({
    mutationFn: (input: { categoryId: string; matcherValue: string }) =>
      categorizationApi.createRule({
        name: `Regra ${input.matcherValue}`.slice(0, 120),
        matcherKind: 'PHRASE',
        matcherValue: input.matcherValue,
        categoryId: input.categoryId,
        accountId: transaction.accountId,
        transactionType: transaction.type,
        priority: 500,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categorizationRules })
      setOffer(null)
      setRuleNotice(
        'Regra criada. Ela vale para as próximas importações; os lançamentos já existentes não mudam.',
      )
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível criar a regra.')
    },
  })
  const unchanged = value === (transaction.categoryId ?? '')
  const activeCategories = (categoriesQuery.data?.items ?? []).filter((category) => category.active)
  const offerCategoryName =
    activeCategories.find((category) => category.id === offer?.categoryId)?.name ?? 'esta categoria'
  const equivalentRule =
    offer !== null &&
    (rulesQuery.data ?? []).some(
      (rule) =>
        rule.active &&
        rule.categoryId === offer.categoryId &&
        (rule.matcherValue ?? '').trim().toLowerCase() === offer.matcherValue.toLowerCase(),
    )
  const showOffer = offer !== null && rulesQuery.isSuccess && !equivalentRule

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (unchanged) {
          setError('Escolha uma categoria diferente ou use “Sem categoria”.')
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
        <p role="alert" className="text-secondary text-danger">
          {error}
        </p>
      ) : null}
      {ruleNotice ? (
        <p role="status" className="text-secondary text-income">
          {ruleNotice}
        </p>
      ) : null}
      {showOffer && offer ? (
        <div className="rounded-card border border-line bg-surface-muted p-3">
          <p className="text-copy text-ink">
            Criar uma regra para “{offer.matcherValue}” e classificar como {offerCategoryName}?
          </p>
          <p className="mt-1 text-secondary text-ink-muted">
            A regra vale para as próximas importações. Nenhum lançamento já existente muda.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              loading={createRule.isPending}
              loadingLabel="Criando…"
              onClick={() => createRule.mutate(offer)}
            >
              Criar regra
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOffer(null)}
              disabled={createRule.isPending}
            >
              Agora não
            </Button>
          </div>
        </div>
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
          Usar sem categoria
        </Button>
      </div>
    </form>
  )
}
