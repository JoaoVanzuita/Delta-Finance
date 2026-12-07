import { tagsApi, transactionsApi, type Tag, type Transaction } from '@/lib/api/finance'
import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api/problem'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

import { TagChip } from './TagChip'

/**
 * Seletor de tags com criação inline e gravação integral (PUT).
 *
 * <p>Preserva as escolhas anteriores em caso de falha e, numa colisão de nome, recarrega o
 * catálogo para oferecer a tag já existente em vez de duplicá-la.</p>
 */
export function TransactionTagsEditor({
  transaction,
  onSaved,
}: {
  readonly transaction: Transaction
  readonly onSaved?: () => void
}) {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<string[]>(() =>
    (transaction.tags ?? []).map((tag) => tag.id),
  )
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const tagsQuery = useQuery({
    queryKey: queryKeys.tagsIncludingArchived,
    queryFn: () => tagsApi.tags(true),
  })
  const tags = tagsQuery.data?.tags ?? []
  const selectedSet = new Set(selected)

  const save = useMutation({
    mutationFn: (tagIds: string[]) => transactionsApi.replaceTags(transaction.id, tagIds),
    onSuccess: async () => {
      setError(null)
      setDraft('')
      await invalidateTransactionViews(queryClient)
      await queryClient.invalidateQueries({
        queryKey: queryKeys.transactionDetail(transaction.id),
      })
      onSaved?.()
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível salvar as tags.')
      if (caught instanceof ApiError && caught.code === 'TAG_NAME_CONFLICT') {
        void tagsQuery.refetch()
      }
    },
  })

  const create = useMutation({
    mutationFn: (name: string) => tagsApi.createTag({ name }),
    onSuccess: async (tag) => {
      setDraft('')
      setSelected((current) => [...new Set([...current, tag.id])])
      await queryClient.invalidateQueries({ queryKey: queryKeys.tags })
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível criar a tag.')
      if (caught instanceof ApiError && caught.code === 'TAG_NAME_CONFLICT') {
        void tagsQuery.refetch()
      }
    },
  })

  function toggle(tag: Tag) {
    setSelected((current) =>
      current.includes(tag.id) ? current.filter((id) => id !== tag.id) : [...current, tag.id],
    )
  }

  function commit(tagIds = selected) {
    setError(null)
    save.mutate(tagIds)
  }

  return (
    <section className="rounded-card border border-line bg-surface-muted p-4" aria-label="Tags">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-body-sm font-semibold text-ink">Tags</h4>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          loading={save.isPending}
          loadingLabel="Salvando…"
          onClick={() => commit()}
        >
          Salvar tags
        </Button>
      </div>
      <p className="mt-1 text-caption text-ink-muted">
        Marque quantas quiser. Tags arquivadas podem ser mantidas ou removidas.
      </p>
      {error ? (
        <Alert variant="danger" className="mt-2">
          {error}
        </Alert>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        {tags.map((tag) => {
          const active = selectedSet.has(tag.id)
          return (
            <button
              key={tag.id}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(tag)}
              className={
                active
                  ? 'rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus'
                  : 'rounded-pill opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus'
              }
            >
              <TagChip tag={tag} />
            </button>
          )
        })}
        {tags.length === 0 && !tagsQuery.isLoading ? (
          <span className="text-body-sm text-ink-muted">Nenhuma tag cadastrada ainda.</span>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-body-sm">
          <span className="font-medium text-ink">Nova tag</span>
          <Input
            className="mt-1"
            value={draft}
            maxLength={60}
            placeholder="Ex.: café"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                if (draft.trim()) create.mutate(draft.trim())
              }
            }}
          />
        </label>
        <Button
          type="button"
          variant="secondary"
          disabled={!draft.trim()}
          loading={create.isPending}
          loadingLabel="Criando…"
          onClick={() => draft.trim() && create.mutate(draft.trim())}
        >
          Criar e marcar
        </Button>
      </div>
      {tagsQuery.isError ? (
        <p className="mt-2 text-caption text-expense">Não foi possível carregar o catálogo.</p>
      ) : null}
    </section>
  )
}
