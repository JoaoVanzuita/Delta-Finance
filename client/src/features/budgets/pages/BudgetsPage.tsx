import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'

import {
  budgetsApi,
  categoriesApi,
  type BudgetGroup,
  type BudgetLimit,
  type BudgetMonth,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { currentCivilMonth, formatCivilMonth, formatDateTime, formatMoney } from '@/lib/format'
import { invalidateBudgetViews } from '@/lib/invalidation'
import { useMonthParam } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'
import { FixedBillsSection } from '@/features/recurring/components/FixedBillsSection'
import { GoalsSection } from '@/features/goals/components/GoalsSection'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { HeroFigure, MeterBar, MonthHeader } from '@/components/ui/v2'
import { PageFrame } from '@/components/ui/v2/PageFrame'

import { BudgetLimitEditor } from '../components/BudgetLimitEditor'
import { BudgetRow } from '../components/BudgetRow'
import { InlineLimitEditor } from '../components/InlineLimitEditor'

function daysLeft(month: string): number | null {
  if (month !== currentCivilMonth()) return null
  const today = new Date()
  const last = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  return last - today.getDate()
}

/** Configuração recuperável mesmo quando a leitura do consumo falha. */
function groupFromLimit(limit: BudgetLimit, names: ReadonlyMap<string, string>): BudgetGroup {
  return {
    scope: limit.scope,
    categoryId: limit.categoryId,
    categoryName:
      limit.scope === 'GENERAL'
        ? 'Mês inteiro'
        : (names.get(limit.categoryId ?? '') ?? 'Categoria'),
    canSetLimit: !limit.derived,
    limitVersion: limit.version,
    limitWriteToken: limit.writeToken,
    spent: null,
    limit: limit.limit,
    remaining: null,
    percentage: null,
    band: null,
    excludedCount: null,
    limitEffectiveFrom: limit.effectiveFrom,
    limitDerived: limit.derived,
  }
}

/**
 * Planejar (feature 032): Orçamento, Contas fixas e Metas em uma página.
 * `/recurring` fica como detalhe de regras e `/goals` ancora em Metas.
 */
export function BudgetsPage() {
  return (
    <ValueVisibilityProvider>
      <PlanningContent />
    </ValueVisibilityProvider>
  )
}

function PlanningContent() {
  const queryClient = useQueryClient()
  const location = useLocation()
  const { month, setMonth } = useMonthParam()
  const [editing, setEditing] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [editorMonth, setEditorMonth] = useState(month)
  if (editorMonth !== month) {
    setEditorMonth(month)
    setEditing(null)
    setAdding(false)
  }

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
      void queryClient.refetchQueries({ queryKey: queryKeys.budgetMonth(month), type: 'active' })
    }
    window.addEventListener('focus', refreshOnReturn)
    document.addEventListener('visibilitychange', refreshOnReturn)
    return () => {
      window.removeEventListener('focus', refreshOnReturn)
      document.removeEventListener('visibilitychange', refreshOnReturn)
    }
  }, [month, queryClient])

  // `/goals` e `/recurring` ancoram na seção correspondente.
  useEffect(() => {
    if (!location.hash) return
    document.getElementById(location.hash.slice(1))?.scrollIntoView?.({ block: 'start' })
  }, [location.hash])

  const data: BudgetMonth | undefined = monthQuery.data?.month
  const general = data?.general
  const groups = data?.categories ?? []
  const categoryNames = new Map<string, string>()
  for (const group of data ? [data.general, ...data.categories] : []) {
    if (group.categoryId) categoryNames.set(group.categoryId, group.categoryName)
  }
  for (const category of categoriesQuery.data?.items ?? []) {
    categoryNames.set(category.id, category.name)
  }
  const recovered = (limitsQuery.data?.items ?? []).map((limit) =>
    groupFromLimit(limit, categoryNames),
  )
  const rows = data ? groups : recovered.filter((group) => group.scope === 'CATEGORY')
  const generalDerived = general?.limitDerived === true
  const noAccounts = data?.quality.coverage === 'UNKNOWN' && data.quality.reason === 'NO_ACCOUNTS'

  const spent = general?.spent == null ? null : Number(general.spent)
  const limit = general?.limit == null ? null : Number(general.limit)
  const remaining = spent != null && limit != null ? limit - spent : null
  const over = remaining != null && remaining < 0
  const left = daysLeft(month)

  async function refreshed() {
    setEditing(null)
    setAdding(false)
    await invalidateBudgetViews(queryClient)
  }

  const errorMessage =
    monthQuery.error instanceof ApiError
      ? monthQuery.error.message
      : 'Não foi possível carregar os gastos. Tente novamente.'

  return (
    <PageFrame width="narrow" className="space-y-2">
      <MonthHeader month={month} onChange={setMonth} />

      {monthQuery.isLoading ? (
        <div role="status" aria-live="polite" aria-busy="true" className="space-y-3">
          <span className="sr-only">Carregando orçamento…</span>
          <Skeleton className="h-32 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      ) : null}

      {monthQuery.isError ? (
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
      ) : null}

      {data?.quality.coverage === 'UNKNOWN' ? (
        <Alert variant="warning">
          {noAccounts ? (
            <>
              <p>Cadastre uma conta para acompanhar os gastos deste mês.</p>
              <Link to="/accounts/new" className="mt-2 inline-block text-action underline">
                Cadastrar conta
              </Link>
            </>
          ) : (
            <>
              <p>Como os dados deste mês estão indisponíveis, verifique as conexões.</p>
              <Link to="/settings/integration" className="mt-2 inline-block text-action underline">
                Abrir conexões
              </Link>
            </>
          )}
        </Alert>
      ) : null}

      {data?.quality.coverage === 'PARTIAL' ? (
        <Alert variant="info">
          <p className="font-semibold text-ink">Dados parciais</p>
          <details className="mt-1">
            <summary className="cursor-pointer text-action">Detalhes</summary>
            <ul className="mt-1 space-y-1">
              {data.quality.sources.map((source, index) => (
                <li key={`${source.label}-${index}`}>
                  {source.label}
                  {source.lastImportCompletedAt
                    ? ` · última importação ${formatDateTime(source.lastImportCompletedAt)}`
                    : ''}
                  {source.coverage ? ` · ${source.coverage}` : ''}
                </li>
              ))}
            </ul>
          </details>
        </Alert>
      ) : null}

      {data && general ? (
        <section aria-label="Orçamento do mês">
          <HeroFigure
            caption={
              limit == null ? 'Gasto no mês' : over ? 'Acima do limite' : 'Ainda pode gastar'
            }
            value={limit == null ? general.spent : String(Math.abs(remaining ?? 0).toFixed(2))}
            tone={over ? 'danger' : 'ink'}
          >
            {limit != null && spent != null ? (
              <div className="flex flex-col gap-2">
                <MeterBar
                  value={spent}
                  max={limit}
                  label={`Uso do limite de ${formatCivilMonth(month)}`}
                />
                {editing === 'GENERAL' && !generalDerived ? null : (
                  <p className="numeric text-secondary text-ink-muted">
                    {formatMoney(general.spent)} de{' '}
                    {generalDerived ? (
                      formatMoney(general.limit)
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditing('GENERAL')}
                        aria-label="Editar limite do mês"
                        className="min-h-11 underline decoration-dotted underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      >
                        {formatMoney(general.limit)}
                      </button>
                    )}
                    {left == null ? '' : ` · faltam ${left} ${left === 1 ? 'dia' : 'dias'}`}
                  </p>
                )}
              </div>
            ) : null}
            {limit == null && rows.every((group) => group.limit == null) ? (
              <Button type="button" variant="secondary" onClick={() => setEditing('GENERAL')}>
                Definir limite do mês
              </Button>
            ) : null}
          </HeroFigure>
          {editing === 'GENERAL' && !generalDerived ? (
            <InlineLimitEditor
              month={month}
              group={general}
              label="mês inteiro"
              onDone={refreshed}
              onCancel={() => setEditing(null)}
              onConflict={() => void monthQuery.refetch()}
            />
          ) : null}
        </section>
      ) : null}

      {data || rows.length > 0 ? (
        <section aria-label="Limites por categoria" className="pt-5">
          <ul className="divide-y divide-divider overflow-hidden rounded-card bg-surface py-1.5">
            {rows.map((group) => {
              const key = `${group.scope}-${group.categoryId ?? 'none'}`
              return (
                <li key={key} className="list-none">
                  <ul>
                    <BudgetRow group={group} month={month} onEditLimit={() => setEditing(key)} />
                  </ul>
                  {editing === key ? (
                    <InlineLimitEditor
                      month={month}
                      group={group}
                      label={group.categoryName}
                      onDone={refreshed}
                      onCancel={() => setEditing(null)}
                      onConflict={() => void monthQuery.refetch()}
                    />
                  ) : null}
                </li>
              )
            })}
            <li className="px-4 py-0.5">
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="flex min-h-11 items-center gap-2 text-copy text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Limite para outra categoria
              </button>
            </li>
          </ul>
        </section>
      ) : null}

      <FixedBillsSection month={month} />
      <GoalsSection />

      <BudgetLimitEditor
        key={`${adding ? 'open' : 'closed'}-${month}`}
        open={adding}
        month={month}
        groups={data ? [data.general, ...data.categories] : recovered}
        categories={categoriesQuery.data?.items ?? []}
        generalDerived={generalDerived || rows.some((group) => group.limit != null)}
        onClose={() => setAdding(false)}
        onSaved={refreshed}
      />

      <span className="sr-only" aria-live="polite">
        {monthQuery.isSuccess ? `Planejamento de ${formatCivilMonth(month)} carregado.` : ''}
      </span>
    </PageFrame>
  )
}
