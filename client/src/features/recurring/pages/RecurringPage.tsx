import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import {
  accountsApi,
  categoriesApi,
  recurringApi,
  type RecurringImpact,
  type RecurringRule,
} from '@/lib/api/finance'
import { currentCivilMonth, formatDate, shiftCivilMonth } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { Select } from '@/components/ui/select'

import { AgendaFeedback } from '../components/AgendaFeedback'
import { HorizonField } from '../components/HorizonField'
import { IdentificationQueue } from '../components/IdentificationQueue'
import { MatchReview } from '../components/MatchReview'
import { OccurrenceDetailDialog } from '../components/OccurrenceDetailDialog'
import { OccurrenceRow } from '../components/OccurrenceRow'
import { RecurringSummary } from '../components/RecurringSummary'
import { RuleEditor } from '../components/RuleEditor'
import { RuleHistory } from '../components/RuleHistory'
import { RuleList } from '../components/RuleList'
import { accountName, monthBounds, SOURCE_PURGED } from '../labels'

type View = 'agenda' | 'identification' | 'rules'

const VIEWS: ReadonlyArray<readonly [View, string]> = [
  ['agenda', 'Agenda'],
  ['identification', 'Identificação'],
  ['rules', 'Regras'],
]

type Overlay =
  | { readonly kind: 'detail'; readonly id: string; readonly impact?: RecurringImpact }
  | { readonly kind: 'search'; readonly id: string }
  | { readonly kind: 'editor'; readonly rule?: RecurringRule }
  | { readonly kind: 'history'; readonly rule: RecurringRule }
  | null

export function RecurringPage() {
  return (
    <ValueVisibilityProvider>
      <Agenda />
    </ValueVisibilityProvider>
  )
}

function Agenda() {
  const queryClient = useQueryClient()
  const [month, setMonth] = useState(() => currentCivilMonth())
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [view, setView] = useState<View>('agenda')
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [purged, setPurged] = useState(false)

  const bounds = monthBounds(month)
  const filters = {
    ...bounds,
    accountId: accountId || undefined,
    categoryId: categoryId || undefined,
  }
  const settings = useQuery({
    queryKey: queryKeys.recurringSettings,
    queryFn: () => recurringApi.settings(),
  })
  const rules = useQuery({
    queryKey: queryKeys.recurringRules,
    queryFn: () => recurringApi.rules(),
  })
  const agenda = useInfiniteQuery({
    queryKey: queryKeys.recurringAgenda(filters),
    queryFn: ({ pageParam }) => recurringApi.agenda({ ...filters, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  })
  const summary = useQuery({
    queryKey: queryKeys.recurringSummary(month),
    queryFn: () => recurringApi.summary(bounds.from, bounds.to),
  })
  const accounts = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () => accountsApi.accounts(),
  })
  const categories = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => categoriesApi.categories(),
  })

  const accountItems = accounts.data?.items ?? []
  const categoryItems = categories.data?.items ?? []
  const ruleItems = rules.data?.items ?? []
  const occurrences = agenda.data?.pages.flatMap((page) => page.items) ?? []
  const coverage = agenda.data?.pages[0]?.coverage
  const firstRule = rules.isSuccess && ruleItems.length === 0
  const error = agenda.error ?? rules.error ?? summary.error
  const loading = agenda.isPending || rules.isPending

  const createButton = (
    <Button type="button" onClick={() => setOverlay({ kind: 'editor' })}>
      Criar regra
    </Button>
  )

  function sourcePurged() {
    setOverlay(null)
    setPurged(true)
    queryClient.removeQueries({ queryKey: queryKeys.recurring })
  }

  function clearFilters() {
    setAccountId('')
    setCategoryId('')
    setMonth(currentCivilMonth())
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Agenda de compromissos" actions={firstRule ? undefined : createButton} />
      {purged ? <Alert variant="warning">{SOURCE_PURGED}</Alert> : null}

      {error ? (
        <AgendaFeedback
          error={error}
          onRetry={() => {
            void agenda.refetch()
            void rules.refetch()
            void summary.refetch()
          }}
        />
      ) : loading ? (
        <AgendaFeedback loading />
      ) : firstRule ? (
        <EmptyState
          icon={<CalendarClock className="size-5" />}
          title="Você ainda não tem regras, então comece pelo compromisso que vem a seguir."
          action={createButton}
        />
      ) : (
        <>
          <nav aria-label="Seções das previsões" className="flex flex-wrap gap-2">
            {VIEWS.map(([value, label]) => (
              <Button
                key={value}
                type="button"
                variant={view === value ? 'primary' : 'secondary'}
                aria-pressed={view === value}
                onClick={() => setView(value)}
              >
                {label}
              </Button>
            ))}
          </nav>

          {view === 'rules' ? (
            <RuleList
              rules={ruleItems}
              onEdit={(rule) => setOverlay({ kind: 'editor', rule })}
              onHistory={(rule) => setOverlay({ kind: 'history', rule })}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex items-end gap-1">
                  <IconButton
                    label="Mês anterior"
                    onClick={() => setMonth(shiftCivilMonth(month, -1))}
                  >
                    <ChevronLeft className="size-5" />
                  </IconButton>
                  <Field id="recurring-month" label="Período">
                    <Input
                      id="recurring-month"
                      type="month"
                      value={month}
                      onChange={(event) => event.target.value && setMonth(event.target.value)}
                    />
                  </Field>
                  <IconButton
                    label="Próximo mês"
                    onClick={() => setMonth(shiftCivilMonth(month, 1))}
                  >
                    <ChevronRight className="size-5" />
                  </IconButton>
                </div>
                <Field id="recurring-account" label="Conta bancária">
                  <Select
                    id="recurring-account"
                    value={accountId}
                    onChange={(event) => setAccountId(event.target.value)}
                  >
                    <option value="">Todas</option>
                    {accountItems.map((account) => (
                      <option key={account.id} value={account.id}>
                        {accountName(account)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field id="recurring-category" label="Categoria">
                  <Select
                    id="recurring-category"
                    value={categoryId}
                    onChange={(event) => setCategoryId(event.target.value)}
                  >
                    <option value="">Todas</option>
                    {categoryItems.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                {settings.data ? (
                  <HorizonField key={settings.data.version} settings={settings.data} />
                ) : null}
              </div>

              {coverage && !coverage.complete && coverage.gapFrom && coverage.gapTo ? (
                <details className="text-body-sm text-ink-muted">
                  <summary className="min-h-11 cursor-pointer py-2">Cobertura parcial</summary>
                  <p>
                    {formatDate(coverage.gapFrom)} a {formatDate(coverage.gapTo)}
                  </p>
                </details>
              ) : null}

              {view === 'identification' ? (
                <IdentificationQueue
                  occurrences={occurrences}
                  onSearch={(occurrence) => setOverlay({ kind: 'search', id: occurrence.id })}
                />
              ) : (
                <>
                  {summary.data ? <RecurringSummary summary={summary.data} /> : null}
                  {occurrences.length === 0 ? (
                    <EmptyState
                      title="Nenhuma previsão combina com estes filtros, então experimente outro período."
                      action={
                        <Button type="button" variant="secondary" onClick={clearFilters}>
                          Limpar filtros
                        </Button>
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      {occurrences.map((occurrence) => (
                        <OccurrenceRow
                          key={occurrence.id}
                          occurrence={occurrence}
                          onAction={() => setOverlay({ kind: 'detail', id: occurrence.id })}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
              {agenda.hasNextPage ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void agenda.fetchNextPage()}
                >
                  Carregar mais
                </Button>
              ) : null}
            </>
          )}
        </>
      )}

      {overlay?.kind === 'detail' ? (
        <OccurrenceDetailDialog
          occurrenceId={overlay.id}
          impact={overlay.impact}
          onImpact={(impact) => setOverlay({ kind: 'detail', id: overlay.id, impact })}
          onSearch={() => setOverlay({ kind: 'search', id: overlay.id })}
          onClose={() => setOverlay(null)}
          onSourcePurged={sourcePurged}
        />
      ) : null}
      {overlay?.kind === 'search' ? (
        <MatchReview
          occurrenceId={overlay.id}
          onClose={() => setOverlay(null)}
          onConfirmed={(impact) => setOverlay({ kind: 'detail', id: overlay.id, impact })}
          onSourcePurged={sourcePurged}
        />
      ) : null}
      {overlay?.kind === 'editor' ? (
        <RuleEditor
          rule={overlay.rule}
          accounts={accountItems}
          categories={categoryItems}
          onClose={() => setOverlay(null)}
          onSaved={() => setOverlay(null)}
        />
      ) : null}
      {overlay?.kind === 'history' ? (
        <RuleHistory rule={overlay.rule} onClose={() => setOverlay(null)} />
      ) : null}
    </div>
  )
}
