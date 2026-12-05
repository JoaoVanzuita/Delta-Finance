import { useState, type FormEvent, type ReactNode } from 'react'

import { SlidersHorizontal, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { Field } from '@/components/ui/field'
import { MonthStepper } from '@/components/ui/month-stepper'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import {
  UNCATEGORIZED_CATEGORY_ID,
  type DashboardFilters as DashboardFiltersValue,
  type DashboardPeriod,
} from '@/features/dashboard/api'
import type { Account, Category } from '@/lib/api/finance'
import { useValueVisibility } from '@/features/dashboard/visibility'
import { amountRangeError, dateRangeError, normalizeAmountInput } from '@/lib/filters'
import { formatDate } from '@/lib/format'
import { TRANSACTION_ORIGIN_LABELS, TRANSACTION_TYPE_LABELS } from '@/lib/labels'

interface DashboardFiltersProps {
  readonly value: DashboardFiltersValue
  readonly month: string
  readonly monthly: boolean
  readonly onMonthChange: (month: string) => void
  readonly accounts: readonly Account[]
  readonly categories: readonly Category[]
  readonly onApply: (filters: DashboardFiltersValue) => void
}

const PERIOD_OPTIONS: ReadonlyArray<{ value: DashboardPeriod; label: string }> = [
  { value: 'WEEK', label: 'Semana' },
  { value: 'MONTH', label: 'Mês' },
  { value: 'YEAR', label: 'Ano' },
]

function FilterChip({
  children,
  onRemove,
}: {
  readonly children: ReactNode
  readonly onRemove: () => void
}) {
  return (
    <span className="inline-flex min-h-11 items-center gap-1 rounded-pill border border-line bg-surface-muted py-1 pr-1 pl-3 text-caption font-medium text-ink sm:min-h-9">
      {children}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remover filtro ${typeof children === 'string' ? children : ''}`.trim()}
        className="inline-flex size-11 items-center justify-center rounded-pill text-ink-muted hover:bg-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:size-7"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </span>
  )
}

export function DashboardFilters({
  value,
  month,
  monthly,
  onMonthChange,
  accounts,
  categories,
  onApply,
}: DashboardFiltersProps) {
  const { formatMoney: formatVisibleMoney } = useValueVisibility()
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [advancedDraft, setAdvancedDraft] = useState(value)
  const [advancedError, setAdvancedError] = useState<string>()

  const advancedDateError = dateRangeError(
    advancedDraft.from || undefined,
    advancedDraft.to || undefined,
    { maxDays: 366 },
  )
  const advancedAmountError = amountRangeError(
    advancedDraft.minAmount ? normalizeAmountInput(advancedDraft.minAmount) : undefined,
    advancedDraft.maxAmount ? normalizeAmountInput(advancedDraft.maxAmount) : undefined,
  )
  const visibleError = advancedAmountError ?? advancedDateError

  const accountNames = new Map(
    accounts.map((account) => [account.id, account.alias ?? account.institutionName ?? 'Conta']),
  )
  const categoryNames = new Map(categories.map((category) => [category.id, category.name] as const))
  categoryNames.set(UNCATEGORIZED_CATEGORY_ID, 'Sem categoria')

  const activeChips: Array<{ key: string; label: string; remove: () => void }> = []
  for (const accountId of value.accountIds ?? []) {
    activeChips.push({
      key: `account-${accountId}`,
      label: `Conta: ${accountNames.get(accountId) ?? 'Conta'}`,
      remove: () =>
        onApply({
          ...value,
          accountIds: (value.accountIds ?? []).filter((id) => id !== accountId),
        }),
    })
  }
  if (value.categoryId) {
    activeChips.push({
      key: 'category',
      label: `Categoria: ${categoryNames.get(value.categoryId) ?? 'Categoria'}`,
      remove: () => onApply({ ...value, categoryId: undefined }),
    })
  }
  if (value.type) {
    activeChips.push({
      key: 'type',
      label: `Tipo: ${TRANSACTION_TYPE_LABELS[value.type] ?? value.type}`,
      remove: () => onApply({ ...value, type: undefined }),
    })
  }
  if (value.origin) {
    activeChips.push({
      key: 'origin',
      label: `Origem: ${TRANSACTION_ORIGIN_LABELS[value.origin] ?? value.origin}`,
      remove: () => onApply({ ...value, origin: undefined }),
    })
  }
  if (value.minAmount) {
    activeChips.push({
      key: 'min',
      label: `Valor mínimo: ${formatVisibleMoney(value.minAmount)}`,
      remove: () => onApply({ ...value, minAmount: undefined }),
    })
  }
  if (value.maxAmount) {
    activeChips.push({
      key: 'max',
      label: `Valor máximo: ${formatVisibleMoney(value.maxAmount)}`,
      remove: () => onApply({ ...value, maxAmount: undefined }),
    })
  }
  if (!monthly) {
    const label = [
      value.from ? `De ${formatDate(value.from)}` : '',
      value.to ? `Até ${formatDate(value.to)}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
    activeChips.push({
      key: 'period',
      label: label || (value.period === 'WEEK' ? 'Semana' : 'Ano'),
      remove: () => onMonthChange(month),
    })
  }

  function openAdvanced() {
    setAdvancedDraft(value)
    setAdvancedError(undefined)
    setAdvancedOpen(true)
  }

  function submitAdvanced(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (visibleError) {
      setAdvancedError(visibleError)
      return
    }
    const minAmount = advancedDraft.minAmount
      ? normalizeAmountInput(advancedDraft.minAmount)
      : undefined
    const maxAmount = advancedDraft.maxAmount
      ? normalizeAmountInput(advancedDraft.maxAmount)
      : undefined
    if (advancedDraft.minAmount && !minAmount) {
      setAdvancedError('Informe um valor mínimo decimal válido.')
      return
    }
    if (advancedDraft.maxAmount && !maxAmount) {
      setAdvancedError('Informe um valor máximo decimal válido.')
      return
    }
    onApply({
      ...advancedDraft,
      minAmount,
      maxAmount,
    })
    setAdvancedOpen(false)
  }

  function toggleAccount(accountId: string) {
    const current = advancedDraft.accountIds ?? []
    setAdvancedDraft({
      ...advancedDraft,
      accountIds: current.includes(accountId)
        ? current.filter((id) => id !== accountId)
        : [...current, accountId],
    })
  }

  const advancedCount = [
    (value.accountIds ?? []).length > 0,
    Boolean(value.categoryId),
    Boolean(value.type),
    Boolean(value.origin),
    Boolean(value.minAmount),
    Boolean(value.maxAmount),
  ].filter(Boolean).length

  return (
    <section
      aria-labelledby="dashboard-filters-heading"
      className="rounded-panel border border-line bg-surface px-4 py-3 shadow-[var(--shadow-card)] sm:px-5"
    >
      <h2 id="dashboard-filters-heading" className="sr-only">
        Período e filtros do dashboard
      </h2>

      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        {monthly ? <MonthStepper month={month} onChange={onMonthChange} /> : null}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={openAdvanced}
            leadingIcon={<SlidersHorizontal aria-hidden="true" className="size-4" />}
          >
            Mais filtros
            {advancedCount > 0 ? (
              <span className="rounded-pill bg-primary px-2 py-0.5 text-caption font-semibold text-on-primary">
                {advancedCount}
                <span className="sr-only"> filtros ativos</span>
              </span>
            ) : null}
          </Button>
          {activeChips.length > 0 ? (
            <Button type="button" variant="ghost" onClick={() => onApply({ period: 'MONTH' })}>
              Limpar
            </Button>
          ) : null}
        </div>
      </div>

      {activeChips.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          {activeChips.map((chip) => (
            <FilterChip key={chip.key} onRemove={chip.remove}>
              {chip.label}
            </FilterChip>
          ))}
        </div>
      ) : null}

      <Drawer
        open={advancedOpen}
        onClose={() => setAdvancedOpen(false)}
        title="Filtros do dashboard"
        width="md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAdvancedOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="dashboard-advanced-filters">
              Aplicar filtros
            </Button>
          </div>
        }
      >
        <form
          id="dashboard-advanced-filters"
          onSubmit={submitAdvanced}
          className="space-y-5"
          aria-describedby={advancedError ? 'advanced-filters-error' : undefined}
        >
          {advancedError ? (
            <p
              id="advanced-filters-error"
              role="alert"
              className="rounded-card border border-expense/35 bg-expense-soft p-3 text-body-sm text-ink"
            >
              {advancedError}
            </p>
          ) : null}

          <fieldset>
            <legend className="text-body-sm font-semibold text-ink">
              Contas e cartões
              <span className="ml-1 font-normal text-ink-muted">(opcional)</span>
            </legend>
            <p className="mt-1 text-caption text-ink-muted">
              Nenhuma selecionada significa todas as contas e cartões.
            </p>
            <div className="mt-2 max-h-52 space-y-1 overflow-y-auto rounded-control border border-line p-2">
              {accounts.length === 0 ? (
                <p className="p-2 text-body-sm text-ink-muted">Nenhuma conta disponível.</p>
              ) : null}
              {accounts.map((account) => (
                <label
                  key={account.id}
                  className="flex min-h-11 items-center gap-2 rounded-control px-2 text-body-sm text-ink hover:bg-surface-muted"
                >
                  <input
                    type="checkbox"
                    checked={(advancedDraft.accountIds ?? []).includes(account.id)}
                    onChange={() => toggleAccount(account.id)}
                    className="size-4 rounded border-line"
                  />
                  <span className="truncate">
                    {account.alias ?? account.institutionName ?? 'Conta'}
                  </span>
                  <span className="ml-auto text-caption text-ink-muted">{account.currency}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="advanced-category" label="Categoria">
              <Select
                id="advanced-category"
                value={advancedDraft.categoryId ?? ''}
                onChange={(event) =>
                  setAdvancedDraft({
                    ...advancedDraft,
                    categoryId: event.target.value || undefined,
                  })
                }
              >
                <option value="">Todas</option>
                <option value={UNCATEGORIZED_CATEGORY_ID}>Sem categoria</option>
                {categories
                  .filter((category) => category.active && category.kind !== 'TRANSFER')
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </Select>
            </Field>

            <Field id="advanced-type" label="Tipo">
              <Select
                id="advanced-type"
                value={advancedDraft.type ?? ''}
                onChange={(event) =>
                  setAdvancedDraft({ ...advancedDraft, type: event.target.value || undefined })
                }
              >
                <option value="">Todos</option>
                {Object.entries(TRANSACTION_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="advanced-origin" label="Origem">
              <Select
                id="advanced-origin"
                value={advancedDraft.origin ?? ''}
                onChange={(event) =>
                  setAdvancedDraft({ ...advancedDraft, origin: event.target.value || undefined })
                }
              >
                <option value="">Todas</option>
                {Object.entries(TRANSACTION_ORIGIN_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              id="advanced-min"
              label="Valor mínimo"
              hint="Em reais; vírgula ou ponto decimal."
            >
              <Input
                id="advanced-min"
                inputMode="decimal"
                placeholder="0,00"
                value={advancedDraft.minAmount ?? ''}
                onChange={(event) =>
                  setAdvancedDraft({
                    ...advancedDraft,
                    minAmount: event.target.value || undefined,
                  })
                }
              />
            </Field>

            <Field id="advanced-max" label="Valor máximo">
              <Input
                id="advanced-max"
                inputMode="decimal"
                placeholder="0,00"
                value={advancedDraft.maxAmount ?? ''}
                onChange={(event) =>
                  setAdvancedDraft({
                    ...advancedDraft,
                    maxAmount: event.target.value || undefined,
                  })
                }
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="dashboard-period" label="Período">
              <Select
                id="dashboard-period"
                value={advancedDraft.period ?? 'MONTH'}
                onChange={(event) =>
                  setAdvancedDraft({
                    ...advancedDraft,
                    period: event.target.value as DashboardPeriod,
                    from: undefined,
                    to: undefined,
                  })
                }
              >
                {PERIOD_OPTIONS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="dashboard-from" label="De">
              <Input
                id="dashboard-from"
                type="date"
                value={advancedDraft.from ?? ''}
                onChange={(event) =>
                  setAdvancedDraft({ ...advancedDraft, from: event.target.value || undefined })
                }
              />
            </Field>
            <Field id="dashboard-to" label="Até">
              <Input
                id="dashboard-to"
                type="date"
                value={advancedDraft.to ?? ''}
                onChange={(event) =>
                  setAdvancedDraft({ ...advancedDraft, to: event.target.value || undefined })
                }
              />
            </Field>
          </div>
        </form>
      </Drawer>
    </section>
  )
}
