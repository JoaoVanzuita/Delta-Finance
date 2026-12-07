import { ArrowUpRight, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { Skeleton } from '@/components/ui/skeleton'
import { CategoryIcon } from '@/features/categories/CategoryIcon'
import type { ReportEntry } from '@/features/dashboard/api'
import { MoneyText } from '@/features/dashboard/visibility'
import { formatDate, formatPercent, plural } from '@/lib/format'

import { entryHref } from '../entry-link'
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

/** Descrição estruturada para que a ocultação atualize o drawer aberto. */
export type DrillDescription =
  | {
      readonly kind: 'category'
      readonly amount: string
      readonly count: number
      readonly share: number
      readonly noun: 'receitas' | 'despesas'
    }
  | {
      readonly kind: 'period'
      readonly income: string
      readonly expenses: string
      readonly result: string
    }

export function drillDescriptionNode(
  drill: DrillDescription | undefined,
  fallback: string,
): ReactNode {
  if (!drill) return fallback
  if (drill.kind === 'category') {
    return (
      <>
        <MoneyText value={drill.amount} /> em {plural(drill.count, 'lançamento', 'lançamentos')} ·{' '}
        {formatPercent(drill.share, { maximumFractionDigits: 1 })} das {drill.noun}
      </>
    )
  }
  return (
    <>
      Receitas <MoneyText value={drill.income} /> · Despesas <MoneyText value={drill.expenses} /> ·
      Resultado <MoneyText value={drill.result} />
    </>
  )
}

interface DashboardDrillDownDrawerProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly title: string
  readonly description?: ReactNode
  readonly drill?: DrillDescription
  readonly entries: readonly ReportEntry[]
  readonly accountNames: ReadonlyMap<string, string>
  readonly categoryNames: ReadonlyMap<string, string>
  readonly isLoading: boolean
  readonly isError: boolean
  readonly changed?: boolean
  readonly isFetchingNextPage: boolean
  readonly hasMore: boolean
  readonly onLoadMore: () => void
  readonly onRetry: () => void
  readonly onReload?: () => void
}

/** Detalhamento contextual sem perder período, filtros ou posição do Dashboard. */
export function DashboardDrillDownDrawer({
  open,
  onClose,
  title,
  description,
  drill,
  entries,
  accountNames,
  categoryNames,
  isLoading,
  isError,
  changed = false,
  isFetchingNextPage,
  hasMore,
  onLoadMore,
  onRetry,
  onReload,
}: DashboardDrillDownDrawerProps) {
  const renderedDescription =
    typeof description === 'string'
      ? drillDescriptionNode(drill, description)
      : (description ?? drillDescriptionNode(drill, ''))
  const visibleEntries = changed ? [] : entries

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      description={renderedDescription}
      width="lg"
      bodyClassName="space-y-4"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-caption text-ink-muted">
            {plural(visibleEntries.length, 'entrada carregada', 'entradas carregadas')}
          </p>
          {!changed && hasMore ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isFetchingNextPage}
              loadingLabel="Carregando…"
              onClick={onLoadMore}
            >
              Carregar mais
            </Button>
          ) : null}
        </div>
      }
    >
      {isLoading ? (
        <div className="space-y-3" role="status" aria-live="polite">
          <span className="sr-only">Carregando detalhamento…</span>
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="size-9 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      ) : null}

      {changed ? (
        <div role="alert" className="rounded-card border border-warning/40 bg-warning/5 p-4">
          <p className="text-body-sm font-semibold text-ink">
            Os lançamentos mudaram. Abra a composição atualizada.
          </p>
          {onReload ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={onReload}
              leadingIcon={<RefreshCw aria-hidden="true" className="size-4" />}
            >
              Abrir composição atualizada
            </Button>
          ) : null}
        </div>
      ) : null}

      {isError && !changed ? (
        <div role="alert" className="rounded-card border border-expense/30 bg-expense-soft p-4">
          <p className="text-body-sm font-semibold text-ink">Não foi possível carregar o detalhe</p>
          <p className="mt-1 text-caption text-ink-muted">Tente novamente.</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={onRetry}
            leadingIcon={<RefreshCw aria-hidden="true" className="size-4" />}
          >
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError && !changed && visibleEntries.length === 0 ? (
        <p className="rounded-card border border-dashed border-line-strong p-5 text-body-sm text-ink-muted">
          Nenhuma entrada compõe este total com os filtros atuais.
        </p>
      ) : null}

      {!isLoading && visibleEntries.length > 0 ? (
        <ul className="divide-y divide-line rounded-card border border-line">
          {visibleEntries.map((entry) => {
            const categoryName = entry.categoryId
              ? (categoryNames.get(entry.categoryId) ?? 'Sem categoria')
              : 'Sem categoria'
            const accountName = entry.accountId
              ? (accountNames.get(entry.accountId) ?? 'Conta')
              : undefined
            const contribution = entry.contribution
            const hasAdjustment =
              entry.received != null ||
              entry.appliedToMonth != null ||
              entry.unappliedAmount != null ||
              entry.purchaseId != null ||
              entry.originalAmount != null
            return (
              <li key={`${entry.source}-${entry.id}`} className="flex items-stretch">
                <Link
                  to={entryHref(entry)}
                  className="flex min-w-0 flex-1 items-start gap-3 px-3 py-3 transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                >
                  <CategoryIcon
                    id={entry.categoryId ?? '00000000-0000-0000-0000-000000000000'}
                    name={categoryName}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body-sm font-medium text-ink">
                      {entry.description || 'Sem descrição'}
                    </p>
                    <p className="mt-0.5 truncate text-caption text-ink-muted">
                      {formatDate(entry.occurredOn)}
                      {accountName ? ` · ${accountName}` : ''} · {categoryName}
                      {analysisNote(entry)}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge variant="neutral">
                        {entry.origin === 'IMPORTED' ? 'Importada' : 'Manual'}
                      </Badge>
                      {entry.source === 'INVOICE_ITEM' ? (
                        <Badge variant="info">Item de fatura</Badge>
                      ) : null}
                      {entry.reasonCode ? (
                        <Badge variant="neutral">
                          {REASON_LABELS[entry.reasonCode] ?? entry.reasonCode}
                        </Badge>
                      ) : null}
                    </div>
                    {hasAdjustment ? (
                      <details className="mt-2 text-caption text-ink-muted">
                        <summary className="cursor-pointer text-action">Detalhes</summary>
                        <dl className="mt-1 grid gap-1 sm:grid-cols-2">
                          {entry.originalAmount != null ? (
                            <div>
                              <dt>Valor original</dt>
                              <dd className="numeric text-ink">
                                <MoneyText
                                  value={entry.originalAmount}
                                  currency={entry.originalCurrency || 'BRL'}
                                />
                              </dd>
                            </div>
                          ) : null}
                          {entry.received != null ? (
                            <div>
                              <dt>Valor recebido</dt>
                              <dd className="numeric text-ink">
                                <MoneyText
                                  value={entry.received}
                                  currency={entry.originalCurrency || 'BRL'}
                                />
                              </dd>
                            </div>
                          ) : null}
                          {entry.acceptedAgainstPurchase != null ? (
                            <div>
                              <dt>Abatido na compra</dt>
                              <dd className="numeric text-ink">
                                <MoneyText value={entry.acceptedAgainstPurchase} />
                              </dd>
                            </div>
                          ) : null}
                          {entry.appliedToMonth != null ? (
                            <div>
                              <dt>Aplicado ao gasto</dt>
                              <dd className="numeric text-ink">
                                <MoneyText value={entry.appliedToMonth} />
                              </dd>
                            </div>
                          ) : null}
                          {entry.unappliedAmount != null ? (
                            <div>
                              <dt>Excedente</dt>
                              <dd className="numeric text-ink">
                                <MoneyText value={entry.unappliedAmount} />
                              </dd>
                            </div>
                          ) : null}
                          {entry.purchaseId ? (
                            <div>
                              <dt>Compra vinculada</dt>
                              <dd className="text-ink">{entry.purchaseId}</dd>
                            </div>
                          ) : null}
                        </dl>
                      </details>
                    ) : null}
                  </div>
                  <span
                    className={[
                      'numeric shrink-0 text-right text-body-sm font-semibold',
                      contribution != null
                        ? contribution.startsWith('-')
                          ? 'text-income'
                          : 'text-expense'
                        : Number(entry.amount) < 0
                          ? 'text-expense'
                          : 'text-income',
                    ].join(' ')}
                  >
                    {contribution != null ? (
                      <MoneyText value={contribution} signDisplay="always" />
                    ) : (
                      <MoneyText value={entry.amount} />
                    )}
                  </span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-ink-muted"
                  />
                </Link>
              </li>
            )
          })}
        </ul>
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
