import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Calculator, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import {
  budgetsApi,
  categoriesApi,
  type BudgetGroup,
  type BudgetLimit,
  type BudgetMonth,
  type BudgetScope,
  type BudgetEntryView,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import {
  currentCivilMonth,
  formatCivilMonth,
  formatDateTime,
  formatMoney,
  formatPercent,
  shiftCivilMonth,
} from '@/lib/format'
import { invalidateBudgetViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'

import { BudgetCategoryRow } from '../components/BudgetCategoryRow'
import { BudgetEntriesDrawer } from '../components/BudgetEntriesDrawer'
import { BudgetLimitEditor, type BudgetEditorTarget } from '../components/BudgetLimitEditor'

interface DrawerState {
  readonly scope: BudgetScope
  readonly categoryId?: string
  readonly view: BudgetEntryView
  readonly targetName: string
}

function summaryLine(group: BudgetGroup | undefined) {
  if (!group) {
    return { spent: null, limit: null, remaining: null, percentage: null, exceeded: false }
  }
  const exceeded = group.remaining != null && group.remaining.startsWith('-')
  return {
    spent: group.spent == null ? null : formatMoney(group.spent),
    limit: group.limit == null ? null : formatMoney(group.limit),
    remaining:
      group.remaining == null
        ? null
        : formatMoney(exceeded ? group.remaining.slice(1) : group.remaining),
    percentage: group.percentage == null ? null : formatPercent(group.percentage),
    exceeded,
  }
}

/** Configuração recuperável mesmo quando a leitura do consumo falha. */
function groupFromLimit(
  limit: BudgetLimit,
  categoryNames: ReadonlyMap<string, string>,
): BudgetGroup {
  const categoryName =
    limit.scope === 'GENERAL'
      ? 'Mês inteiro'
      : (categoryNames.get(limit.categoryId ?? '') ?? 'Categoria')
  return {
    scope: limit.scope,
    categoryId: limit.categoryId,
    categoryName,
    canSetLimit: true,
    limitVersion: limit.version,
    limitWriteToken: limit.writeToken,
    spent: null,
    limit: limit.limit,
    remaining: null,
    percentage: null,
    band: null,
    excludedCount: null,
  }
}

/** Orçamento mensal por categoria com limite geral independente. */
export function BudgetsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const month = searchParams.get('month') ?? currentCivilMonth()
  const [message, setMessage] = useState<string | null>(null)
  const [editor, setEditor] = useState<BudgetEditorTarget | null>(null)

  const monthQuery = useQuery({
    queryKey: queryKeys.budgetMonth(month),
    queryFn: () => budgetsApi.month(month),
  })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const limitsQuery = useQuery({
    queryKey: queryKeys.budgetLimits(month),
    queryFn: () => budgetsApi.limits(month),
    enabled: monthQuery.isError && !monthQuery.data,
  })

  useEffect(() => {
    function refreshOnReturn() {
      if (document.visibilityState !== 'visible') return
      void queryClient.refetchQueries({
        queryKey: queryKeys.budgetMonth(month),
        type: 'active',
      })
    }
    window.addEventListener('focus', refreshOnReturn)
    document.addEventListener('visibilitychange', refreshOnReturn)
    return () => {
      window.removeEventListener('focus', refreshOnReturn)
      document.removeEventListener('visibilitychange', refreshOnReturn)
    }
  }, [month, queryClient])

  const data: BudgetMonth | undefined = monthQuery.data?.month
  const revision = monthQuery.data?.revision ?? undefined
  const general = data?.general
  const groups = data?.categories ?? []
  const summary = summaryLine(general)
  const hasAnyLimit = general?.limit != null || groups.some((group) => group.limit != null)
  const hasAnySpending =
    (general?.spent != null && Number(general.spent) !== 0) ||
    groups.some((group) => group.spent != null && Number(group.spent) !== 0)
  const initialEmpty =
    data != null && data.quality.coverage !== 'UNKNOWN' && !hasAnyLimit && !hasAnySpending
  const noAccounts = data?.quality.coverage === 'UNKNOWN' && data.quality.reason === 'NO_ACCOUNTS'
  const categoryNames = new Map<string, string>()
  for (const group of data ? [data.general, ...data.categories] : []) {
    if (group.categoryId) categoryNames.set(group.categoryId, group.categoryName)
  }
  for (const category of categoriesQuery.data?.items ?? []) {
    categoryNames.set(category.id, category.name)
  }
  const recoveredGroups = (limitsQuery.data?.items ?? []).map((limit) =>
    groupFromLimit(limit, categoryNames),
  )
  const editorGroups = data ? [data.general, ...data.categories] : recoveredGroups

  const drawerViewParam = searchParams.get('drawer')
  const drawerScopeParam = searchParams.get('scope')
  const drawerCategoryId = searchParams.get('categoryId') ?? undefined
  const focusLineId = searchParams.get('focusLineId') ?? undefined
  const requestedPages = Number(searchParams.get('pages'))
  const initialPages =
    Number.isInteger(requestedPages) && requestedPages > 1 ? requestedPages : undefined
  const drawer: DrawerState | null = (() => {
    if (
      !data ||
      (drawerViewParam !== 'contributions' && drawerViewParam !== 'exclusions') ||
      (drawerScopeParam !== 'GENERAL' &&
        drawerScopeParam !== 'CATEGORY' &&
        drawerScopeParam !== 'UNCATEGORIZED')
    ) {
      return null
    }
    const scope = drawerScopeParam as BudgetScope
    const group =
      scope === 'GENERAL'
        ? data.general
        : [data.general, ...data.categories].find(
            (candidate) =>
              candidate.scope === scope &&
              (scope === 'UNCATEGORIZED' || candidate.categoryId === drawerCategoryId),
          )
    if (!group) return null
    return {
      scope,
      categoryId: scope === 'CATEGORY' ? drawerCategoryId : undefined,
      view: drawerViewParam === 'exclusions' ? 'EXCLUSIONS' : 'CONTRIBUTIONS',
      targetName: group.categoryName,
    }
  })()

  function changeMonth(delta: number) {
    setMessage(null)
    setEditor(null)
    const next = new URLSearchParams(searchParams)
    next.set('month', shiftCivilMonth(month, delta))
    next.delete('drawer')
    next.delete('scope')
    next.delete('categoryId')
    next.delete('focusLineId')
    next.delete('pages')
    setSearchParams(next, { replace: true })
  }

  function openEditor(target: BudgetGroup | null) {
    setMessage(null)
    setEditor(
      target == null || target.scope === 'GENERAL'
        ? { scope: 'GENERAL' }
        : { scope: 'CATEGORY', categoryId: target.categoryId ?? undefined },
    )
  }

  function openDrawer(group: BudgetGroup, view: BudgetEntryView) {
    const next = new URLSearchParams(searchParams)
    next.set('month', month)
    next.set('drawer', view === 'EXCLUSIONS' ? 'exclusions' : 'contributions')
    next.set(
      'scope',
      group.scope === 'UNCATEGORIZED'
        ? 'UNCATEGORIZED'
        : group.scope === 'GENERAL'
          ? 'GENERAL'
          : 'CATEGORY',
    )
    if (group.scope === 'CATEGORY' && group.categoryId) {
      next.set('categoryId', group.categoryId)
    } else {
      next.delete('categoryId')
    }
    next.delete('focusLineId')
    next.delete('pages')
    setSearchParams(next, { replace: false })
  }

  function closeDrawer() {
    const next = new URLSearchParams(searchParams)
    next.delete('drawer')
    next.delete('scope')
    next.delete('categoryId')
    next.delete('focusLineId')
    next.delete('pages')
    setSearchParams(next, { replace: true })
  }

  function clearFocusLine() {
    const next = new URLSearchParams(searchParams)
    next.delete('focusLineId')
    setSearchParams(next, { replace: true })
  }

  async function saved(successMessage: string) {
    setMessage(successMessage)
    setEditor(null)
    await invalidateBudgetViews(queryClient)
  }

  async function reloadTarget(target: BudgetEditorTarget): Promise<BudgetGroup | null> {
    const refreshed = await monthQuery.refetch()
    const refreshedMonth = refreshed.data?.month
    if (refreshedMonth) {
      const all = [refreshedMonth.general, ...refreshedMonth.categories]
      const group = all.find((candidate) =>
        target.scope === 'GENERAL'
          ? candidate.scope === 'GENERAL'
          : candidate.scope === 'CATEGORY' && candidate.categoryId === target.categoryId,
      )
      if (group) return group
    }
    const limits = await limitsQuery.refetch()
    const limit = limits.data?.items.find((candidate) =>
      target.scope === 'GENERAL'
        ? candidate.scope === 'GENERAL'
        : candidate.scope === 'CATEGORY' && candidate.categoryId === target.categoryId,
    )
    return limit ? groupFromLimit(limit, categoryNames) : null
  }

  const errorMessage =
    monthQuery.error instanceof ApiError
      ? monthQuery.error.message
      : 'Não foi possível carregar os gastos. Tente novamente.'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orçamento"
        description="Escolha quanto pretende gastar no mês e acompanhe o que já usou."
        meta={
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => changeMonth(-1)}
              aria-label={`Mês anterior, ${formatCivilMonth(shiftCivilMonth(month, -1))}`}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </Button>
            <label className="sr-only" htmlFor="budget-month">
              Mês do orçamento
            </label>
            <input
              id="budget-month"
              type="month"
              value={month}
              onChange={(event) => {
                if (event.target.value) {
                  setSearchParams({ month: event.target.value }, { replace: true })
                }
              }}
              className="min-h-11 rounded-control border border-line bg-surface px-3 text-body-sm text-ink"
              aria-label="Mês do orçamento"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => changeMonth(1)}
              aria-label={`Próximo mês, ${formatCivilMonth(shiftCivilMonth(month, 1))}`}
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          </div>
        }
      />

      {message ? (
        <Alert variant="success" role="status">
          {message}
        </Alert>
      ) : null}

      {monthQuery.isLoading ? (
        <div role="status" aria-live="polite" aria-busy="true" className="space-y-3">
          <span className="sr-only">Carregando orçamento…</span>
          <Skeleton className="h-32 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      ) : null}

      {monthQuery.isError ? (
        <>
          <Alert variant="danger" title="Não foi possível carregar os gastos">
            <p>{errorMessage}</p>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="mt-2 px-0"
              onClick={() => void monthQuery.refetch()}
            >
              Tentar novamente
            </Button>
          </Alert>

          {!data && limitsQuery.isLoading ? (
            <p role="status" className="sr-only">
              Carregando limites…
            </p>
          ) : null}

          {!data && limitsQuery.isError ? (
            <Alert variant="danger" title="Não foi possível carregar os limites">
              <Button
                type="button"
                variant="link"
                size="sm"
                className="mt-2 px-0"
                aria-label="Tentar carregar os limites novamente"
                onClick={() => void limitsQuery.refetch()}
              >
                Tentar novamente
              </Button>
            </Alert>
          ) : null}

          {!data && !limitsQuery.isLoading && !limitsQuery.isError && recoveredGroups.length > 0 ? (
            <section
              aria-labelledby="budget-saved-limits-heading"
              className="rounded-card border border-line bg-surface p-4"
            >
              <h2
                id="budget-saved-limits-heading"
                className="text-section-title font-semibold text-ink"
              >
                Limites salvos
              </h2>
              <ul className="mt-2 divide-y divide-line">
                {recoveredGroups.map((group) => (
                  <li
                    key={`${group.scope}-${group.categoryId ?? 'general'}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-body-sm font-semibold text-ink">{group.categoryName}</p>
                      <p className="numeric text-body-sm text-ink-muted">
                        {group.limit ? formatMoney(group.limit) : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      aria-label={`Editar limite ${
                        group.scope === 'GENERAL' ? 'do mês inteiro' : `de ${group.categoryName}`
                      }`}
                      onClick={() => openEditor(group)}
                    >
                      Editar limite
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      {data ? (
        <>
          {data.quality.coverage === 'UNKNOWN' ? (
            <Alert variant="warning">
              {noAccounts ? (
                <>
                  <p>Cadastre uma conta para acompanhar os gastos deste mês.</p>
                  <Link
                    to="/accounts/new"
                    className="mt-2 inline-block text-action underline underline-offset-4"
                  >
                    Cadastrar conta
                  </Link>
                </>
              ) : (
                <>
                  <p>Como os dados deste mês estão indisponíveis, verifique as conexões.</p>
                  <Link
                    to="/settings/integration"
                    className="mt-2 inline-block text-action underline underline-offset-4"
                  >
                    Abrir conexões
                  </Link>
                </>
              )}
            </Alert>
          ) : null}

          {data.quality.coverage === 'PARTIAL' ? (
            <Alert variant="info">
              <p className="font-semibold text-ink">Dados parciais</p>
              <details className="mt-1">
                <summary className="cursor-pointer text-action">Detalhes</summary>
                <ul className="mt-1 space-y-1">
                  {data.quality.sources.map((source, index) => (
                    <li key={`${source.label}-${index}`}>
                      {source.label}
                      {source.periodStart && source.periodEnd
                        ? ` · janela de ${formatDateTime(source.periodStart)} a ${formatDateTime(source.periodEnd)}`
                        : ''}
                      {source.lastImportCompletedAt
                        ? ` · última importação ${formatDateTime(source.lastImportCompletedAt)}`
                        : ''}
                      {source.lastAttemptAt
                        ? ` · última tentativa ${formatDateTime(source.lastAttemptAt)}`
                        : ''}
                      {source.providerUpdatedAt
                        ? ` · atualização do provedor ${formatDateTime(source.providerUpdatedAt)}`
                        : ''}
                      {source.coverage ? ` · ${source.coverage}` : ''}
                    </li>
                  ))}
                </ul>
              </details>
            </Alert>
          ) : null}

          {initialEmpty ? (
            <EmptyState
              icon={<Calculator className="size-5" />}
              title="Como este mês ainda está sem orçamento, escolha quanto pretende gastar."
              description={
                data.quality.coverage === 'COMPLETE'
                  ? `${formatMoney(general?.spent ?? '0.00')} de gasto conhecido neste mês.`
                  : undefined
              }
              action={
                <Button type="button" onClick={() => openEditor(null)}>
                  Definir limite
                </Button>
              }
            />
          ) : (
            <>
              <section aria-labelledby="budget-general-heading" className="space-y-3">
                <h2
                  id="budget-general-heading"
                  className="text-section-title font-semibold text-ink"
                >
                  Mês inteiro
                </h2>
                <div className="rounded-card border border-line bg-surface p-4">
                  <dl className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <dt className="text-caption text-ink-muted">Gasto</dt>
                      <dd className="numeric text-body font-semibold text-ink">
                        {summary.spent ?? 'Gasto indisponível'}
                      </dd>
                    </div>
                    {summary.limit ? (
                      <div>
                        <dt className="text-caption text-ink-muted">Limite</dt>
                        <dd className="numeric text-body font-semibold text-ink">
                          {summary.limit}
                        </dd>
                      </div>
                    ) : null}
                    {summary.percentage ? (
                      <div>
                        <dt className="text-caption text-ink-muted">Uso do limite</dt>
                        <dd className="numeric text-body font-semibold text-ink">
                          {summary.percentage} do limite
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  {general?.band === 'NEAR' || general?.band === 'REACHED' ? (
                    <div className="mt-3">
                      <Badge variant={general.band === 'NEAR' ? 'warning' : 'expense'}>
                        {general.band === 'NEAR' ? 'Perto do limite' : 'Limite atingido'}
                      </Badge>
                    </div>
                  ) : null}
                  {general?.remaining != null ? (
                    <p className="mt-3 text-body-sm text-ink">
                      {summary.exceeded ? (
                        <span className="font-semibold text-expense">
                          Acima do limite {summary.remaining}
                        </span>
                      ) : (
                        <>
                          Restante{' '}
                          <span className="numeric font-semibold">{summary.remaining}</span>
                        </>
                      )}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {general?.spent != null ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label="Ver composição do mês inteiro"
                        onClick={() => general && openDrawer(general, 'CONTRIBUTIONS')}
                      >
                        Ver composição
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant={general?.limit ? 'secondary' : 'primary'}
                      onClick={() => openEditor(general ?? null)}
                    >
                      {general?.limit ? 'Editar limite' : 'Definir limite'}
                    </Button>
                  </div>
                </div>
              </section>

              {groups.length > 0 ? (
                <section aria-label="Categorias do orçamento" className="space-y-3">
                  <h2 className="text-section-title font-semibold text-ink">Categorias</h2>
                  <ul className="grid gap-3 lg:grid-cols-2">
                    {groups.map((group) => (
                      <li key={`${group.scope}-${group.categoryId ?? 'none'}`}>
                        <BudgetCategoryRow
                          group={group}
                          onEdit={openEditor}
                          onOpenEntries={(selected) => openDrawer(selected, 'CONTRIBUTIONS')}
                          onOpenExclusions={(selected) => openDrawer(selected, 'EXCLUSIONS')}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </>
          )}
        </>
      ) : null}

      <BudgetLimitEditor
        key={`${editor?.scope ?? 'none'}-${editor?.categoryId ?? ''}-${month}-${editor ? 'open' : 'closed'}`}
        open={editor != null}
        month={month}
        groups={editorGroups}
        categories={categoriesQuery.data?.items ?? []}
        initialTarget={editor ?? undefined}
        onClose={() => setEditor(null)}
        onSaved={saved}
        onReloadTarget={reloadTarget}
      />

      {drawer ? (
        <BudgetEntriesDrawer
          open
          month={month}
          revision={revision}
          scope={drawer.scope}
          categoryId={drawer.categoryId}
          view={drawer.view}
          targetName={drawer.targetName}
          categoryNames={categoryNames}
          focusLineId={focusLineId}
          initialPages={initialPages}
          onFocusHandled={clearFocusLine}
          onClose={closeDrawer}
          onReload={() => {
            void monthQuery.refetch()
          }}
        />
      ) : null}

      <span className="sr-only" aria-live="polite">
        {monthQuery.isSuccess ? `Orçamento de ${formatCivilMonth(month)} carregado.` : ''}
      </span>
    </div>
  )
}
