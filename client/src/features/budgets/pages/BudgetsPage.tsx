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
import { currentCivilMonth, formatCivilMonth, formatDateTime } from '@/lib/format'
import { invalidateBudgetViews } from '@/lib/invalidation'
import { useMonthParam } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'
import { FixedBillsSection } from '@/features/recurring/components/FixedBillsSection'
import { GoalsSection } from '@/features/goals/components/GoalsSection'
import { ValueVisibilityProvider } from '@/features/dashboard/visibility'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { HeroFigure, ListSection, MeterBar, MonthHeader, Money, Stat } from '@/components/ui/v2'
import { PageFrame } from '@/components/ui/v2/PageFrame'

import { BudgetLimitEditor } from '../components/BudgetLimitEditor'
import { BudgetRow, useBrlText } from '../components/BudgetRow'

/** Dias restantes do mês corrente, contando hoje. */
function daysLeft(month: string): number | null {
  if (month !== currentCivilMonth()) return null
  const today = new Date()
  const last = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  return last - today.getDate() + 1
}

/** Quanto ainda cabe por dia, arredondado para baixo em centavos. */
function perDay(remaining: number, days: number): string {
  const cents = Math.floor(Math.round(remaining * 100) / days)
  return (cents / 100).toFixed(2)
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
  // `null`: fechado; `{}`: novo limite (escolhe a categoria); `{ target }`: linha tocada.
  const [editor, setEditor] = useState<{ target?: BudgetGroup } | null>(null)
  const [editorMonth, setEditorMonth] = useState(month)
  if (editorMonth !== month) {
    setEditorMonth(month)
    setEditor(null)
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

  // Geral derivado das categorias: só o gasto delas entra na comparação com o limite.
  const limitedSpent = generalDerived && general?.limitedSpent != null ? general.limitedSpent : null
  const spentText = limitedSpent ?? general?.spent
  const spent = spentText == null ? null : Number(spentText)
  const limit = general?.limit == null ? null : Number(general.limit)
  const remaining = spent != null && limit != null ? limit - spent : null
  const over = remaining != null && remaining < 0
  const left = daysLeft(month)
  const text = useBrlText()

  async function refreshed() {
    setEditor(null)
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
            <summary className="cursor-pointer text-action min-h-11 py-2 inline-flex items-center">
              Detalhes
            </summary>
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
          <HeroFigure caption="Gasto no mês" value={general.spent} tone={over ? 'danger' : 'ink'}>
            {limit != null && spent != null ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <MeterBar
                    value={spent}
                    max={limit}
                    label={`Uso do limite de ${formatCivilMonth(month)}`}
                    className="flex-1"
                  />
                  {generalDerived ? null : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setEditor({ target: general })}
                    >
                      Editar limite
                    </Button>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-4">
                  <Stat
                    label="Limite"
                    value={
                      <span className="text-copy font-medium">
                        <Money value={general.limit} />
                      </span>
                    }
                  />
                  <Stat
                    label={over ? 'Acima do limite' : 'Ainda pode gastar'}
                    align="end"
                    value={
                      <span className="text-copy font-medium">
                        <Money
                          value={Math.abs(remaining ?? 0).toFixed(2)}
                          tone={over ? 'danger' : 'ink'}
                        />
                      </span>
                    }
                  />
                </dl>
                {generalDerived || (left != null && remaining != null && remaining > 0) ? (
                  <p className="numeric text-secondary text-ink-muted">
                    {generalDerived
                      ? `${text(spentText)} de ${text(general.limit)} nas categorias com limite`
                      : null}
                    {generalDerived && left != null && remaining != null && remaining > 0
                      ? ' · '
                      : null}
                    {left != null && remaining != null && remaining > 0
                      ? `${text(perDay(remaining, left))} por dia`
                      : null}
                  </p>
                ) : null}
              </div>
            ) : null}
            {limit == null && rows.every((group) => group.limit == null) ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditor({ target: general })}
              >
                Definir limite do mês
              </Button>
            ) : null}
          </HeroFigure>
        </section>
      ) : null}

      {data || rows.length > 0 ? (
        <ListSection
          title="Por categoria"
          footer={{ add: { label: 'Limite para categoria', onClick: () => setEditor({}) } }}
        >
          {rows.map((group) => (
            <BudgetRow
              key={`${group.scope}-${group.categoryId ?? 'none'}`}
              group={group}
              month={month}
              onOpen={(target) => setEditor({ target })}
            />
          ))}
        </ListSection>
      ) : null}

      <FixedBillsSection month={month} />
      <GoalsSection />

      <BudgetLimitEditor
        key={`${editor ? 'open' : 'closed'}-${month}-${editor?.target?.categoryId ?? editor?.target?.scope ?? 'new'}`}
        open={editor != null}
        month={month}
        target={editor?.target}
        groups={data ? [data.general, ...data.categories] : recovered}
        categories={categoriesQuery.data?.items ?? []}
        generalDerived={generalDerived || rows.some((group) => group.limit != null)}
        onClose={() => setEditor(null)}
        onSaved={refreshed}
        onReloadTarget={async (reload) => {
          const fresh = (await monthQuery.refetch()).data?.month
          if (!fresh) return null
          return reload.scope === 'GENERAL'
            ? fresh.general
            : (fresh.categories.find((item) => item.categoryId === reload.categoryId) ?? null)
        }}
      />

      <span className="sr-only" aria-live="polite">
        {monthQuery.isSuccess ? `Planejamento de ${formatCivilMonth(month)} carregado.` : ''}
      </span>
    </PageFrame>
  )
}
