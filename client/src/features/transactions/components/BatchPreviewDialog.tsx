import { categorizationApi, type CategoryBatch } from '@/lib/api/finance'
import { useEffect, useRef, useState } from 'react'

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { ApiError } from '@/lib/api/problem'
import { formatDate, formatMoney, plural } from '@/lib/format'
import { CATEGORY_BATCH_PROTECTION_LABELS } from '@/lib/labels'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

type BatchGroup = NonNullable<CategoryBatch['currencies']>[number]

/**
 * Acima deste tamanho o lote exige revisão antes de aplicar.
 *
 * <p>Até o limite, aplicar categoria, tag ou estado de análise em um conjunto pequeno é uma ação
 * direta: o lote é aplicado e o aviso oferece desfazer pelo prazo já vigente no servidor.
 */
const DIRECT_APPLY_LIMIT = 50

/** Maior atraso aceito por `setTimeout`; acima disso o navegador dispara na hora. */
const MAX_TIMEOUT = 2_147_483_647

/**
 * Prévia, aplicação e undo de lote.
 *
 * <p>Mostra o conjunto completo (não apenas a amostra), grupos de moeda/status/natureza,
 * protegidos e overrides. Incluir overrides exige ação explícita. Falhas parciais são
 * reportadas por transação e podem ser repetidas sem reaplicar o que já foi aplicado.
 *
 * <p>Conjuntos de até {@link DIRECT_APPLY_LIMIT} itens são aplicados sem etapa de confirmação,
 * a menos que haja correção manual a sobrescrever: sobrescrever correção manual continua exigindo
 * inclusão explícita.
 */
export function BatchPreviewDialog({
  open,
  request,
  onClose,
}: {
  readonly open: boolean
  readonly request: {
    mode:
      'SIMILAR' | 'SELECTION' | 'ALL_FILTER' | 'RULE' | 'SET_EXCLUDED' | 'ADD_TAG' | 'REMOVE_TAG'
    categoryId?: string
    tagId?: string
    targetTagId?: string
    targetExcludedFromAnalysis?: boolean
    selectionMode?: 'SELECTION' | 'ALL_FILTER'
    transactionIds?: string[]
    excludedTransactionIds?: string[]
    referenceTransactionId?: string
    ruleId?: string
    accountId?: string
    categoryFilterId?: string
    uncategorized?: boolean
    type?: string
    status?: string
    origin?: string
    from?: string
    to?: string
    currency?: string
    q?: string
    prefix?: boolean
    minAmount?: string
    maxAmount?: string
  } | null
  readonly onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [includeProtected, setIncludeProtected] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const previewRequest = { ...request, includeProtected }
  const preview = useQuery({
    queryKey: queryKeys.categorizationBatchPreview(previewRequest),
    queryFn: () =>
      categorizationApi.preview({
        mode: request?.mode ?? 'SELECTION',
        categoryId: request?.categoryId,
        tagId: request?.tagId,
        targetTagId: request?.targetTagId,
        targetExcludedFromAnalysis: request?.targetExcludedFromAnalysis,
        selectionMode: request?.selectionMode,
        transactionIds: request?.transactionIds,
        excludedTransactionIds: request?.excludedTransactionIds,
        referenceTransactionId: request?.referenceTransactionId,
        ruleId: request?.ruleId,
        accountId: request?.accountId,
        categoryFilterId: request?.categoryFilterId,
        uncategorized: request?.uncategorized,
        type: request?.type,
        status: request?.status,
        origin: request?.origin,
        from: request?.from,
        to: request?.to,
        currency: request?.currency,
        q: request?.q,
        prefix: request?.prefix,
        minAmount: request?.minAmount,
        maxAmount: request?.maxAmount,
        includeProtected,
      }),
    enabled:
      open &&
      (request?.mode === 'SET_EXCLUDED'
        ? request.targetExcludedFromAnalysis !== undefined
        : request?.mode === 'ADD_TAG' || request?.mode === 'REMOVE_TAG'
          ? Boolean(request.targetTagId)
          : Boolean(request?.categoryId)),
  })
  const apply = useMutation({
    mutationFn: (id: string) => categorizationApi.apply(id),
    onSuccess: async (result) => {
      await invalidateTransactionViews(queryClient)
      await queryClient.invalidateQueries({
        queryKey: queryKeys.categorizationBatchItemsFull(result.id),
      })
    },
  })
  const undo = useMutation({
    mutationFn: (id: string) => categorizationApi.undo(id),
    onSuccess: async (result) => {
      await invalidateTransactionViews(queryClient)
      await queryClient.invalidateQueries({
        queryKey: queryKeys.categorizationBatchItemsFull(result.id),
      })
    },
  })
  const result = undo.data ?? apply.data
  // Depois de aplicar/desfazer, a lista completa deve continuar presa ao lote que produziu o
  // resultado; a prévia pode ser recriada pela invalidação e não deve trocar o conjunto exibido.
  const batch = result ?? preview.data
  const batchView = batch
  const itemsQuery = useInfiniteQuery({
    queryKey: queryKeys.categorizationBatchItemsFull(batch?.id ?? ''),
    queryFn: ({ pageParam }) => categorizationApi.batchItems(batch?.id ?? '', pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
    enabled: showAll && Boolean(batch?.id),
  })
  const error = apply.error ?? undo.error ?? preview.error ?? itemsQuery.error
  const groups = (values: BatchGroup[] | undefined) => (values ?? []).filter((group) => group.key)
  const fullItems = itemsQuery.data?.pages.flatMap((page) => page.items) ?? []
  const displayItems = showAll ? fullItems : (batchView?.sample ?? [])

  const [direct, setDirect] = useState(false)
  const [undoExpiredFor, setUndoExpiredFor] = useState<string | null>(null)
  const appliedDirectly = useRef<string | null>(null)
  const directEligible =
    !result &&
    preview.data != null &&
    preview.data.status === 'PREVIEW' &&
    (preview.data.candidateCount ?? 0) <= DIRECT_APPLY_LIMIT &&
    (preview.data.overrideCount ?? 0) === 0

  useEffect(() => {
    const batchId = preview.data?.id
    if (!directEligible || !batchId || appliedDirectly.current === batchId) return
    appliedDirectly.current = batchId
    setDirect(true)
    apply.mutate(batchId)
  }, [directEligible, preview.data?.id, apply])

  // O aviso de desfazer respeita a janela informada pelo servidor e desaparece quando ela acaba.
  const undoDeadline = result?.undoExpiresAt ? Date.parse(result.undoExpiresAt) : Number.NaN
  const resultId = result?.id ?? null
  useEffect(() => {
    if (resultId == null || Number.isNaN(undoDeadline)) return
    const remaining = Math.max(undoDeadline - Date.now(), 0) + 50
    // Acima do maior atraso aceito por setTimeout, a janela é longa o bastante para o aviso ficar.
    if (remaining > MAX_TIMEOUT) return
    const timer = window.setTimeout(() => setUndoExpiredFor(resultId), remaining)
    return () => window.clearTimeout(timer)
  }, [resultId, undoDeadline])
  const undoOpen = resultId != null && undoExpiredFor !== resultId
  const canUndo = Boolean(result) && !undo.data && undoOpen

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={direct ? 'Aplicação em lote' : 'Prévia do lote'}
      size="lg"
      busy={apply.isPending || undo.isPending}
    >
      {error ? (
        <Alert variant="danger" className="mb-4">
          {error instanceof ApiError ? error.message : 'Não foi possível processar o lote.'}
        </Alert>
      ) : null}
      {batchView ? (
        <div className="space-y-4">
          {direct ? (
            <p role="status" className="text-body-sm text-ink">
              {result
                ? `Aplicado a ${plural(result.appliedCount, 'lançamento', 'lançamentos')}.`
                : `Aplicando ${plural(batchView.affectedCount, 'alteração', 'alterações')}…`}
            </p>
          ) : null}
          <p className="text-caption text-ink-muted">
            {batchView.mode === 'SET_EXCLUDED'
              ? `Estado: ${batchView.targetExcludedFromAnalysis ? 'ignorar nas análises' : 'incluir nas análises'}`
              : `Categoria: ${batchView.categoryName ?? batchView.categoryId}`}{' '}
            · Origem:{' '}
            {batchView.mode === 'RULE'
              ? 'regra local'
              : batchView.mode === 'SET_EXCLUDED'
                ? 'escolha de análise'
                : 'correção manual'}
            {direct ? null : <> · Expira em {formatDate(batchView.previewExpiresAt ?? '')}</>}
          </p>
          {!direct ? (
            <>
              <dl className="grid gap-2 text-body-sm sm:grid-cols-4">
                <div>
                  <dt className="text-ink-muted">Candidatos</dt>
                  <dd className="font-semibold text-ink">{batchView.candidateCount}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Serão alterados</dt>
                  <dd className="font-semibold text-ink">{batchView.affectedCount}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Protegidos</dt>
                  <dd className="font-semibold text-ink">{batchView.protectedCount}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Mantidos por correção manual</dt>
                  <dd className="font-semibold text-ink">{batchView.overrideCount ?? 0}</dd>
                </div>
              </dl>
              {batchView.similarityCriterion ? (
                <p className="rounded-control border border-line bg-surface-muted p-3 text-caption text-ink-muted">
                  <span className="font-medium text-ink">Critério de semelhança:</span>{' '}
                  {batchView.similarityCriterion}
                </p>
              ) : null}
              {batchView.coverage && batchView.coverage.status !== 'FULL' ? (
                <Alert variant="warning" title="Busca parcial">
                  A prévia usa a busca disponível ({batchView.coverage.indexedCount} de{' '}
                  {batchView.coverage.totalCount}). Resultados ainda não atualizados não entram no
                  lote.
                </Alert>
              ) : null}
              <div className="grid gap-2 text-caption text-ink-muted sm:grid-cols-3">
                <p>
                  <span className="font-medium text-ink">Campos afetados:</span>{' '}
                  {(batchView.affectedFields ?? []).join(', ') || 'categoria e origem'}
                </p>
                <p>
                  <span className="font-medium text-ink">Moedas:</span>{' '}
                  {groups(batchView.currencies)
                    .map((group) =>
                      group.total
                        ? `${group.key} (${group.count}) ${formatMoney(group.total, group.key)}`
                        : `${group.key} (${group.count})`,
                    )
                    .join(' · ') || 'não informadas'}
                </p>
                <p>
                  <span className="font-medium text-ink">Status:</span>{' '}
                  {groups(batchView.statuses)
                    .map((group) => `${group.key} (${group.count})`)
                    .join(' · ') || 'não informado'}
                </p>
                <p>
                  <span className="font-medium text-ink">Naturezas:</span>{' '}
                  {groups(batchView.natures)
                    .map((group) => `${group.key} (${group.count})`)
                    .join(' · ') || 'não informadas'}
                </p>
                <p>
                  <span className="font-medium text-ink">Tipos:</span>{' '}
                  {groups(batchView.types)
                    .map((group) => `${group.key} (${group.count})`)
                    .join(' · ') || 'não informados'}
                </p>
              </div>
              {(batchView.overrideCount ?? 0) > 0 ? (
                <label className="flex min-h-11 items-start gap-2 rounded-control border border-warning/40 bg-warning-soft p-3 text-body-sm text-ink">
                  <input
                    type="checkbox"
                    className="mt-1 size-5 rounded border-line"
                    checked={includeProtected}
                    onChange={(event) => setIncludeProtected(event.target.checked)}
                  />
                  <span>
                    Incluir {plural(batchView.overrideCount, 'transação', 'transações')} com
                    correção manual. Elas serão sobrescritas de forma explícita e identificadas na
                    lista.
                  </span>
                </label>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-caption text-ink-muted">
                  {showAll
                    ? `${fullItems.length} de ${plural(batchView.candidateCount, 'item carregado', 'itens carregados')}`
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
              <div className="max-h-72 overflow-auto rounded-card border border-line">
                <ul className="divide-y divide-line">
                  {displayItems.map((item) => (
                    <li
                      key={item.transactionId}
                      className="flex flex-wrap items-center gap-2 px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 text-body-sm text-ink">
                        {item.description ?? item.transactionId}
                        <span className="block text-caption text-ink-muted">
                          {item.accountName ?? 'Conta'} · {item.postedOn ?? '—'}
                          {item.previousCategoryId
                            ? ` · categoria anterior: ${item.previousCategoryName ?? item.previousCategoryId}`
                            : ''}
                          {item.previousCategorySource
                            ? ` · origem anterior: ${item.previousCategorySource}`
                            : ''}
                          {item.previousExcludedFromAnalysis != null
                            ? ` · análise anterior: ${item.previousExcludedFromAnalysis ? 'ignorada' : 'incluída'}`
                            : ''}
                        </span>
                        {item.errorCode ? (
                          <span className="block text-caption text-expense">
                            {CATEGORY_BATCH_PROTECTION_LABELS[item.errorCode] ?? item.errorCode}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-caption text-ink-muted">{item.result}</span>
                      {item.amount ? (
                        <span className="numeric text-body-sm text-ink">
                          {formatMoney(item.amount, item.currency ?? 'BRL')}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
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
            </>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              {result ? 'Fechar' : 'Cancelar'}
            </Button>
            {result && canUndo ? (
              <>
                {(result.failedCount ?? 0) > 0 ? (
                  <Button
                    loading={apply.isPending}
                    loadingLabel="Repetindo…"
                    onClick={() => apply.mutate(result.id)}
                  >
                    Repetir {plural(result.failedCount, 'falha', 'falhas')}
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  loading={undo.isPending}
                  loadingLabel="Desfazendo…"
                  onClick={() => undo.mutate(result.id)}
                >
                  Desfazer
                </Button>
              </>
            ) : null}
            {!result ? (
              <Button
                loading={apply.isPending}
                loadingLabel="Aplicando…"
                onClick={() => batch && apply.mutate(batch.id)}
                disabled={batchView.status !== 'PREVIEW'}
              >
                Confirmar {plural(batchView.affectedCount, 'alteração', 'alterações')}
              </Button>
            ) : null}
          </div>
          {result && !undo.data && !undoOpen ? (
            <p role="status" className="text-caption text-ink-muted">
              Prazo para desfazer encerrado.
            </p>
          ) : null}
          {result ? (
            <p role="status" className="text-caption text-ink-muted">
              {plural(result.appliedCount, 'aplicada', 'aplicadas')},{' '}
              {plural(result.failedCount, 'falha', 'falhas')},{' '}
              {plural(result.protectedCount, 'protegida', 'protegidas')}.
              {undo.data
                ? undo.data.status === 'REVERTED'
                  ? ' Reversão concluída para todo o lote.'
                  : ' Reversão parcial: parte das transações foi preservada.'
                : ''}
            </p>
          ) : null}
        </div>
      ) : preview.isLoading ? (
        <p className="text-body-sm text-ink-muted" role="status">
          Calculando o conjunto…
        </p>
      ) : null}
    </Dialog>
  )
}
