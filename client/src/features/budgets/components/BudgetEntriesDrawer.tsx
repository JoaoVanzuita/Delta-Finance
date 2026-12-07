import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'

import {
  budgetsApi,
  type BudgetEntry,
  type BudgetEntryView,
  type BudgetScope,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { formatDate, formatMoney } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { Skeleton } from '@/components/ui/skeleton'
import { analysisDateLabel } from '@/lib/analysisDate'

const REASON_LABELS: Record<string, string> = {
  SOURCE_REMOVED: 'Removido na origem',
  PENDING_PURCHASE: 'Compra pendente',
  PENDING: 'Lançamento pendente',
  INVOICE_PAYMENT: 'Pagamento de fatura',
  OWN_TRANSFER: 'Transferência entre suas contas',
  INVESTMENT_MOVEMENT: 'Movimento de investimento',
  IGNORED_BY_USER: 'Ignorada nas análises',
  FOREIGN_CURRENCY: 'Sem conversão para reais',
  UNLINKED_REFUND: 'Reembolso sem compra vinculada',
  INCOME: 'Receita',
  PURCHASE_CAP: 'Valor da compra já abatido',
  PERIOD_CAP: 'Sem gasto disponível para abater',
  NO_EXPENSE_EFFECT: 'Sem efeito no gasto',
}

export interface BudgetEntriesDrawerProps {
  readonly open: boolean
  readonly month: string
  readonly revision?: string
  readonly scope: BudgetScope
  readonly categoryId?: string
  readonly view: BudgetEntryView
  readonly targetName: string
  readonly categoryNames?: ReadonlyMap<string, string>
  readonly focusLineId?: string
  readonly initialPages?: number
  readonly onFocusHandled?: () => void
  readonly onClose: () => void
  readonly onReload: () => void
}

const UNCATEGORIZED_ID = '00000000-0000-0000-0000-000000000000'

function categoryLabel(id: string | null | undefined, names?: ReadonlyMap<string, string>): string {
  if (!id || id === UNCATEGORIZED_ID) return 'Sem categoria'
  return names?.get(id) ?? 'Categoria'
}

function titleFor(scope: BudgetScope, view: BudgetEntryView, targetName: string): string {
  if (view === 'EXCLUSIONS') {
    return scope === 'GENERAL'
      ? 'Lançamentos fora do gasto do mês'
      : `Lançamentos fora do gasto de ${targetName}`
  }
  return scope === 'GENERAL' ? 'Composição do mês' : `Composição de ${targetName}`
}

function entryHref(entry: BudgetEntry): string | null {
  if (entry.sourceType === 'TRANSACTION' && entry.transactionId) {
    return `/transactions?transactionId=${encodeURIComponent(entry.transactionId)}`
  }
  if (entry.sourceType === 'INVOICE_ITEM' && entry.invoiceId && entry.itemId) {
    return `/invoices/${encodeURIComponent(entry.invoiceId)}?itemId=${encodeURIComponent(entry.itemId)}`
  }
  if (entry.sourceType === 'INVOICE_PAYMENT' && entry.invoiceId && entry.paymentId) {
    return `/invoices/${encodeURIComponent(entry.invoiceId)}?paymentId=${encodeURIComponent(entry.paymentId)}`
  }
  if (entry.sourceType === 'OFFICIAL_BILL' && entry.invoiceId) {
    return `/invoices/${encodeURIComponent(entry.invoiceId)}`
  }
  return null
}

function budgetReturnTo(
  month: string,
  scope: BudgetScope,
  categoryId: string | undefined,
  view: BudgetEntryView,
  lineId: string,
  pages: number,
): string {
  const params = new URLSearchParams({
    month,
    drawer: view === 'EXCLUSIONS' ? 'exclusions' : 'contributions',
    scope,
    focusLineId: lineId,
    pages: String(Math.max(1, pages)),
  })
  if (scope === 'CATEGORY' && categoryId) params.set('categoryId', categoryId)
  return `/budgets?${params.toString()}`
}

function withReturnTo(href: string, returnTo: string, month: string): string {
  const separator = href.includes('?') ? '&' : '?'
  return `${href}${separator}${new URLSearchParams({ month, returnTo })}`
}

/** Composição paginada; o valor só é somado no backend. */
export function BudgetEntriesDrawer({
  open,
  month,
  revision,
  scope,
  categoryId,
  view,
  targetName,
  categoryNames,
  focusLineId,
  initialPages,
  onFocusHandled,
  onClose,
  onReload,
}: BudgetEntriesDrawerProps) {
  const query = useInfiniteQuery({
    queryKey: queryKeys.budgetEntries(month, scope, categoryId ?? '', view, revision ?? ''),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      budgetsApi.entries(month, {
        scope,
        categoryId,
        view,
        expectedRevision: pageParam ? undefined : revision,
        cursor: pageParam,
        pageSize: 50,
      }),
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
    enabled: open && Boolean(revision),
    retry: false,
  })

  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  const pagesLoaded = query.data?.pages.length ?? 1
  const { fetchNextPage, hasNextPage, isError, isFetchingNextPage } = query
  const changed = query.error instanceof ApiError && query.error.code === 'SPENDING_VIEW_CHANGED'
  const failed = query.isError && !changed
  // Uma revisão antiga não pode manter linhas na tela, mesmo quando o erro surge na continuação.
  const visibleItems = changed ? [] : items
  const handledFocus = useRef<string | null>(null)

  useEffect(() => {
    if (!initialPages || initialPages <= pagesLoaded) return
    if (isError || !hasNextPage || isFetchingNextPage) return
    void fetchNextPage()
  }, [initialPages, pagesLoaded, isError, hasNextPage, isFetchingNextPage, fetchNextPage])

  useEffect(() => {
    if (!focusLineId || handledFocus.current === focusLineId) return
    const target = Array.from(document.querySelectorAll<HTMLElement>('[data-line-id]')).find(
      (element) => element.dataset.lineId === focusLineId,
    )
    if (!target) return
    handledFocus.current = focusLineId
    target.focus()
    onFocusHandled?.()
  }, [focusLineId, visibleItems.length, onFocusHandled])
  const emptyCopy =
    view === 'EXCLUSIONS'
      ? 'Nenhum lançamento fora do gasto neste período.'
      : scope === 'GENERAL'
        ? 'Consulte outro mês para ver compras, pois ainda não houve gastos neste período.'
        : 'Consulte outro mês para ver compras, pois ainda não houve gastos nesta categoria no período.'

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={titleFor(scope, view, targetName)}
      width="lg"
      bodyClassName="space-y-3"
    >
      {query.isLoading ? (
        <div role="status" aria-live="polite" className="space-y-2">
          <span className="sr-only">Carregando composição…</span>
          <Skeleton className="h-20 rounded-card" />
          <Skeleton className="h-20 rounded-card" />
        </div>
      ) : null}

      {changed ? (
        <Alert variant="warning" role="alert">
          <p>Os lançamentos mudaram. Abra a composição atualizada.</p>
          <Button type="button" variant="link" size="sm" className="mt-2 px-0" onClick={onReload}>
            Abrir composição atualizada
          </Button>
        </Alert>
      ) : null}

      {failed ? (
        <Alert variant="danger" role="alert">
          <p>Não foi possível carregar o detalhe. Tente novamente.</p>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="mt-2 px-0"
            onClick={() => void query.refetch()}
          >
            Tentar novamente
          </Button>
        </Alert>
      ) : null}

      {!query.isLoading && !query.isError && visibleItems.length === 0 ? (
        <p className="text-body-sm text-ink-muted">{emptyCopy}</p>
      ) : null}

      {visibleItems.length > 0 ? (
        <ul className="space-y-2">
          {visibleItems.map((entry) => {
            const returnTo = budgetReturnTo(
              month,
              scope,
              categoryId,
              view,
              entry.lineId,
              pagesLoaded,
            )
            const href = entryHref(entry)
            return (
              <li key={entry.lineId} className="rounded-card border border-line bg-surface p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-body-sm font-semibold text-ink">
                      {entry.description || 'Lançamento'}
                    </p>
                    <p className="mt-0.5 text-caption text-ink-muted">
                      {formatDate(entry.occurredOn)}
                      {analysisNote(entry)}
                      {scope === 'GENERAL'
                        ? ` · ${categoryLabel(entry.allocatedCategoryId, categoryNames)}`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    {entry.contribution != null ? (
                      <p
                        className={[
                          'numeric text-body-sm font-semibold',
                          entry.contribution.startsWith('-') ? 'text-income' : 'text-ink',
                        ].join(' ')}
                      >
                        {formatMoney(entry.contribution, 'BRL', {
                          signDisplay: 'always',
                        })}
                      </p>
                    ) : (
                      <p className="numeric text-body-sm font-semibold text-ink">
                        {formatMoney(entry.originalAmount, entry.originalCurrency || 'BRL')}
                      </p>
                    )}
                    {entry.reasonCode ? (
                      <p className="text-caption text-ink-muted">
                        {REASON_LABELS[entry.reasonCode] ?? entry.reasonCode}
                      </p>
                    ) : null}
                  </div>
                </div>

                {entry.received != null ||
                entry.appliedToMonth != null ||
                (entry.unappliedAmount != null && entry.unappliedAmount !== '0.00') ||
                entry.purchaseId != null ||
                (entry.sourceCategoryId != null &&
                  entry.sourceCategoryId !== entry.allocatedCategoryId) ? (
                  <details className="mt-2 text-caption text-ink-muted">
                    <summary className="cursor-pointer text-action">Detalhes</summary>
                    <dl className="mt-1 grid gap-1 sm:grid-cols-3">
                      {entry.received != null ? (
                        <div>
                          <dt>Valor recebido</dt>
                          <dd className="numeric text-ink">
                            {formatMoney(entry.received, entry.originalCurrency || 'BRL')}
                          </dd>
                        </div>
                      ) : null}
                      {entry.appliedToMonth != null ? (
                        <div>
                          <dt>Aplicado ao gasto</dt>
                          <dd className="numeric text-ink">
                            {formatMoney(entry.appliedToMonth, 'BRL')}
                          </dd>
                        </div>
                      ) : null}
                      {entry.unappliedAmount != null && entry.unappliedAmount !== '0.00' ? (
                        <div>
                          <dt>Excedente</dt>
                          <dd className="numeric text-ink">
                            {formatMoney(entry.unappliedAmount, 'BRL')}
                          </dd>
                        </div>
                      ) : null}
                      {entry.purchaseId ? (
                        <div>
                          <dt>Compra de origem</dt>
                          <dd>
                            <Link
                              to={withReturnTo(
                                `/transactions?transactionId=${encodeURIComponent(entry.purchaseId)}`,
                                returnTo,
                                month,
                              )}
                              className="text-action underline underline-offset-4"
                            >
                              Ver compra
                            </Link>
                          </dd>
                        </div>
                      ) : null}
                      {entry.sourceCategoryId != null &&
                      entry.sourceCategoryId !== entry.allocatedCategoryId ? (
                        <div>
                          <dt>Categoria de origem</dt>
                          <dd>{categoryLabel(entry.sourceCategoryId, categoryNames)}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </details>
                ) : null}

                {href ? (
                  <Link
                    to={withReturnTo(href, returnTo, month)}
                    data-line-id={entry.lineId}
                    aria-label={`Abrir ${
                      entry.sourceType === 'INVOICE_ITEM'
                        ? 'item da fatura'
                        : entry.sourceType === 'INVOICE_PAYMENT'
                          ? 'pagamento da fatura'
                          : entry.sourceType === 'OFFICIAL_BILL'
                            ? 'fatura do banco'
                            : 'lançamento'
                    }${entry.description ? ` ${entry.description}` : ''}`}
                    className="mt-2 inline-block text-caption text-action underline underline-offset-4"
                  >
                    Abrir lançamento
                  </Link>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}

      {!changed && query.hasNextPage ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void query.fetchNextPage()}
          loading={query.isFetchingNextPage}
          loadingLabel="Carregando composição…"
        >
          Carregar mais
        </Button>
      ) : null}
    </Drawer>
  )
}

/** Texto secundário com o mês da linha quando ele não é a data do lançamento (ADR-0016). */
function analysisNote(entry: {
  analysisDate?: string | null
  analysisDateSource?: Parameters<typeof analysisDateLabel>[0]
}): string {
  const label = analysisDateLabel(entry.analysisDateSource, entry.analysisDate)
  return label ? ` · ${label}` : ''
}
