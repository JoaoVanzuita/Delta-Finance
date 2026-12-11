import { categorizationApi, type CategoryBatch } from '@/lib/api/finance'
import { useState } from 'react'

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { ApiError } from '@/lib/api/problem'
import { formatMoney, plural } from '@/lib/format'
import { CATEGORY_BATCH_PROTECTION_LABELS, CATEGORY_SOURCE_LABELS } from '@/lib/labels'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

type BatchGroup = NonNullable<CategoryBatch['currencies']>[number]

/** Dry-run de regra: conjunto completo, conflitos, protegidos e moedas antes de aplicar. */
export function RulePreviewDialog({
  ruleId,
  onClose,
}: {
  readonly ruleId: string
  readonly onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [showAll, setShowAll] = useState(false)
  const preview = useQuery({
    queryKey: queryKeys.categorizationRulePreview(ruleId),
    queryFn: () => categorizationApi.previewRule(ruleId),
  })
  const apply = useMutation({
    mutationFn: (batchId: string) => categorizationApi.apply(batchId),
    onSuccess: async (result) => {
      await invalidateTransactionViews(queryClient)
      await queryClient.invalidateQueries({
        queryKey: queryKeys.categorizationBatchItemsFull(result.id),
      })
      await queryClient.invalidateQueries({ queryKey: queryKeys.categorizationRulePreview(ruleId) })
    },
  })
  const revert = useMutation({
    mutationFn: () => categorizationApi.revertRule(ruleId),
    onSuccess: async () => {
      await invalidateTransactionViews(queryClient)
      await queryClient.invalidateQueries({ queryKey: queryKeys.categorizationRulePreview(ruleId) })
    },
  })
  const batch = apply.data ?? preview.data
  const applied = apply.data
  const itemsQuery = useInfiniteQuery({
    queryKey: queryKeys.categorizationBatchItemsFull(batch?.id ?? ''),
    queryFn: ({ pageParam }) => categorizationApi.batchItems(batch?.id ?? '', pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
    enabled: showAll && Boolean(batch?.id),
  })
  const currencyGroups = (values: BatchGroup[] | undefined) =>
    (values ?? []).filter((group) => group.key)
  const fullItems = itemsQuery.data?.pages.flatMap((page) => page.items) ?? []
  const displayItems = showAll ? fullItems : (batch?.sample ?? [])

  return (
    <Dialog
      open
      onClose={onClose}
      title="Testar regra em transações"
      size="md"
      busy={apply.isPending || revert.isPending}
    >
      {preview.error || apply.error || revert.error ? (
        <Alert variant="danger" className="mb-4">
          {preview.error instanceof ApiError
            ? preview.error.message
            : apply.error instanceof ApiError
              ? apply.error.message
              : revert.error instanceof ApiError
                ? revert.error.message
                : 'Não foi possível testar a regra.'}
        </Alert>
      ) : null}
      {batch ? (
        <div className="space-y-4">
          <dl className="grid grid-cols-3 gap-2 text-copy">
            <div>
              <dt className="text-ink-muted">Candidatos</dt>
              <dd className="font-semibold text-ink">{batch.candidateCount}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Alteráveis</dt>
              <dd className="font-semibold text-ink">{batch.affectedCount}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Protegidos</dt>
              <dd className="font-semibold text-ink">{batch.protectedCount}</dd>
            </div>
          </dl>
          <p className="rounded-control border border-line bg-surface-muted p-3 text-secondary text-ink-muted">
            <span className="font-medium text-ink">Categoria de destino:</span>{' '}
            {batch.categoryName ?? batch.categoryId ?? 'não informada'}
          </p>
          <p className="rounded-control border border-line bg-surface-muted p-3 text-secondary text-ink-muted">
            <span className="font-medium text-ink">Campos afetados:</span>{' '}
            {(batch.affectedFields ?? []).join(', ') || 'categoria e origem'}
          </p>
          <div className="grid gap-2 text-secondary text-ink-muted sm:grid-cols-3">
            <p>
              <span className="font-medium text-ink">Moedas:</span>{' '}
              {currencyGroups(batch.currencies)
                .map((group) =>
                  group.total
                    ? `${group.key} (${group.count}) ${formatMoney(group.total, group.key)}`
                    : `${group.key} (${group.count})`,
                )
                .join(' · ') || 'não informadas'}
            </p>
            <p>
              <span className="font-medium text-ink">Status:</span>{' '}
              {currencyGroups(batch.statuses)
                .map((group) => `${group.key} (${group.count})`)
                .join(' · ') || 'não informado'}
            </p>
            <p>
              <span className="font-medium text-ink">Naturezas:</span>{' '}
              {currencyGroups(batch.natures)
                .map((group) => `${group.key} (${group.count})`)
                .join(' · ') || 'não informadas'}
            </p>
            <p>
              <span className="font-medium text-ink">Tipos:</span>{' '}
              {currencyGroups(batch.types)
                .map((group) => `${group.key} (${group.count})`)
                .join(' · ') || 'não informados'}
            </p>
          </div>
          {(batch.conflicts ?? []).length > 0 ? (
            <section className="rounded-card border border-warning/40 bg-warning-soft p-3">
              <h4 className="text-copy font-semibold text-ink">Conflitos de regra</h4>
              <ul className="mt-2 space-y-1 text-secondary text-ink-muted">
                {(batch.conflicts ?? []).map((conflict) => (
                  <li key={conflict.ruleId}>
                    {conflict.ruleName ?? conflict.ruleId} · prioridade {conflict.priority}
                    {conflict.specificity != null
                      ? ` · especificidade ${conflict.specificity}`
                      : ''}{' '}
                    ·{' '}
                    {(conflict.winnerCount ?? 0) > 0
                      ? `venceu em ${plural(conflict.winnerCount ?? 0, 'candidato', 'candidatos')}${conflict.winnerReason ? ` (${conflict.winnerReason})` : ''}`
                      : 'não venceu nenhum candidato'}{' '}
                    ·{' '}
                    {plural(
                      conflict.matchedCount,
                      'candidato correspondido',
                      'candidatos correspondidos',
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-secondary text-ink-muted">
              {showAll
                ? plural(fullItems.length, 'item carregado', 'itens carregados')
                : 'Amostra do conjunto'}
            </p>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={() => setShowAll((current) => !current)}
            >
              {showAll ? 'Mostrar amostra' : 'Ver lista completa'}
            </Button>
          </div>
          <ul className="max-h-64 divide-y divide-line overflow-auto rounded-card border border-line">
            {displayItems.map((item) => (
              <li key={item.transactionId} className="px-3 py-2 text-copy text-ink">
                {item.description ?? item.transactionId}
                <span className="block text-secondary text-ink-muted">
                  {item.result}
                  {item.previousCategoryId
                    ? ` · categoria anterior: ${item.previousCategoryName ?? item.previousCategoryId}${
                        item.previousCategorySource
                          ? ` (${CATEGORY_SOURCE_LABELS[item.previousCategorySource] ?? item.previousCategorySource})`
                          : ''
                      }`
                    : ''}
                  {item.errorCode
                    ? ` · ${CATEGORY_BATCH_PROTECTION_LABELS[item.errorCode] ?? item.errorCode}`
                    : ''}
                </span>
              </li>
            ))}
          </ul>
          {showAll && itemsQuery.hasNextPage ? (
            <Button
              type="button"
              variant="secondary"
              loading={itemsQuery.isFetchingNextPage}
              loadingLabel="Carregando…"
              onClick={() => void itemsQuery.fetchNextPage()}
            >
              Carregar mais itens
            </Button>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Fechar
            </Button>
            <Button
              variant="secondary"
              loading={revert.isPending}
              loadingLabel="Revertendo…"
              onClick={() => revert.mutate()}
            >
              Reverter aplicação
            </Button>
            <Button
              loading={apply.isPending}
              loadingLabel="Aplicando…"
              disabled={Boolean(applied) || batch.status !== 'PREVIEW'}
              onClick={() => apply.mutate(batch.id)}
            >
              Aplicar a {plural(batch.affectedCount, 'transação', 'transações')}
            </Button>
            {applied && (applied.failedCount ?? 0) > 0 ? (
              <Button
                variant="secondary"
                loading={apply.isPending}
                loadingLabel="Repetindo…"
                onClick={() => apply.mutate(applied.id)}
              >
                Repetir {plural(applied.failedCount, 'falha', 'falhas')}
              </Button>
            ) : null}
          </div>
          {applied ? (
            <p role="status" className="text-secondary text-ink-muted">
              {plural(applied.appliedCount ?? 0, 'aplicada', 'aplicadas')},{' '}
              {plural(applied.failedCount ?? 0, 'falha', 'falhas')},{' '}
              {plural(applied.protectedCount ?? 0, 'protegida', 'protegidas')}.
            </p>
          ) : null}
          {revert.data ? (
            <p role="status" className="text-secondary text-ink-muted">
              {plural(revert.data.reverted ?? 0, 'transação revertida', 'transações revertidas')}.
            </p>
          ) : null}
        </div>
      ) : preview.isLoading ? (
        <p className="text-copy text-ink-muted" role="status">
          Calculando…
        </p>
      ) : null}
    </Dialog>
  )
}
