import { useRef, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import {
  amountRangeError,
  dateRangeError,
  normalizeAmountInput,
  type TransactionFilterState,
} from '@/features/transactions/filters'
import type { Account, Category } from '@/lib/api/finance'

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pendente' },
  { value: 'POSTED', label: 'Efetivada' },
  { value: 'RECONCILED', label: 'Reconciliada' },
  { value: 'SOURCE_REMOVED', label: 'Removida na origem' },
  { value: 'ALL', label: 'Todos, com removidas na origem' },
]

const TYPE_OPTIONS = [
  { value: 'DEBIT', label: 'Despesa' },
  { value: 'CREDIT', label: 'Receita' },
  { value: 'TRANSFER', label: 'Transferência' },
  { value: 'REFUND', label: 'Reembolso' },
  { value: 'CHARGEBACK', label: 'Chargeback' },
  { value: 'ADJUSTMENT', label: 'Ajuste' },
]

const ORIGIN_OPTIONS = [
  { value: 'IMPORTED', label: 'Importada' },
  { value: 'MANUAL', label: 'Manual' },
]

export function TransactionFiltersDrawer({
  open,
  onClose,
  value,
  accounts,
  categories,
  onApply,
}: {
  readonly open: boolean
  readonly onClose: () => void
  readonly value: TransactionFilterState
  readonly accounts: readonly Account[]
  readonly categories: readonly Category[]
  readonly onApply: (filters: TransactionFilterState) => void
}) {
  const [draft, setDraft] = useState(value)
  const [period, setPeriod] = useState(
    value.from !== undefined || value.to !== undefined ? 'interval' : (value.range ?? 'month'),
  )
  const [error, setError] = useState<string | undefined>(undefined)
  const accountRef = useRef<HTMLSelectElement>(null)

  function update<K extends keyof TransactionFilterState>(key: K, next: TransactionFilterState[K]) {
    setDraft((current) => ({ ...current, [key]: next }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amountError = amountRangeError(draft.minAmount, draft.maxAmount)
    const rangeError = period === 'interval' ? dateRangeError(draft.from, draft.to) : undefined
    if (amountError || rangeError) {
      setError(amountError ?? rangeError)
      return
    }
    onApply({
      ...draft,
      range: period === 'all' ? 'all' : undefined,
      from: period === 'interval' ? draft.from || undefined : undefined,
      to: period === 'interval' ? draft.to || undefined : undefined,
      minAmount: draft.minAmount ? normalizeAmountInput(draft.minAmount) : undefined,
      maxAmount: draft.maxAmount ? normalizeAmountInput(draft.maxAmount) : undefined,
    })
    onClose()
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Filtros de transações"
      width="md"
      initialFocusRef={accountRef}
      footer={
        <div className="flex flex-wrap justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onApply({})
              onClose()
            }}
          >
            Limpar filtros
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" form="transaction-filters-form">
              Aplicar filtros
            </Button>
          </div>
        </div>
      }
    >
      <form id="transaction-filters-form" noValidate className="space-y-4" onSubmit={submit}>
        {error ? (
          <p
            role="alert"
            className="rounded-card border border-expense/35 bg-expense-soft p-3 text-body-sm text-ink"
          >
            {error}
          </p>
        ) : null}

        <Field id="filter-account" label="Conta">
          <Select
            ref={accountRef}
            id="filter-account"
            value={draft.accountId ?? ''}
            onChange={(event) => update('accountId', event.target.value || undefined)}
          >
            <option value="">Todas</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.alias ?? account.institutionName ?? account.id}
              </option>
            ))}
          </Select>
        </Field>

        <Field id="filter-category" label="Categoria">
          <Select
            id="filter-category"
            value={draft.categoryId ?? ''}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                categoryId: event.target.value || undefined,
                uncategorized: undefined,
              }))
            }
          >
            <option value="">Todas</option>
            {categories
              // Categorias fundidas na taxonomia enxuta ficam inativas; só aparecem se já selecionadas.
              .filter((category) => category.active || category.id === draft.categoryId)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </Select>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="filter-status" label="Estado">
            <Select
              id="filter-status"
              value={draft.status ?? ''}
              onChange={(event) => update('status', event.target.value || undefined)}
            >
              <option value="">Todos</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="filter-type" label="Tipo">
            <Select
              id="filter-type"
              value={draft.type ?? ''}
              onChange={(event) => update('type', event.target.value || undefined)}
            >
              <option value="">Todos</option>
              {TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="filter-origin" label="Origem">
            <Select
              id="filter-origin"
              value={draft.origin ?? ''}
              onChange={(event) => update('origin', event.target.value || undefined)}
            >
              <option value="">Todas</option>
              {ORIGIN_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="filter-period" label="Período">
            <Select
              id="filter-period"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              <option value="month">Mês de referência</option>
              <option value="interval">Intervalo personalizado</option>
              <option value="all">Todo o histórico</option>
            </Select>
          </Field>
          {period === 'interval' ? (
            <>
              <Field id="filter-from" label="De">
                <Input
                  id="filter-from"
                  type="date"
                  value={draft.from ?? ''}
                  max={draft.to || undefined}
                  onChange={(event) => update('from', event.target.value || undefined)}
                />
              </Field>
              <Field id="filter-to" label="Até">
                <Input
                  id="filter-to"
                  type="date"
                  value={draft.to ?? ''}
                  min={draft.from || undefined}
                  onChange={(event) => update('to', event.target.value || undefined)}
                />
              </Field>
            </>
          ) : null}
          <Field id="filter-min" label="Valor mínimo" hint="Valor absoluto na moeda do filtro.">
            <Input
              id="filter-min"
              inputMode="decimal"
              value={draft.minAmount ?? ''}
              onChange={(event) => update('minAmount', event.target.value || undefined)}
            />
          </Field>
          <Field id="filter-max" label="Valor máximo">
            <Input
              id="filter-max"
              inputMode="decimal"
              value={draft.maxAmount ?? ''}
              onChange={(event) => update('maxAmount', event.target.value || undefined)}
            />
          </Field>
          <Field id="filter-currency" label="Moeda (ISO-4217)">
            <Input
              id="filter-currency"
              maxLength={3}
              placeholder="BRL"
              value={draft.currency ?? ''}
              onChange={(event) =>
                update('currency', event.target.value.toUpperCase() || undefined)
              }
            />
          </Field>
        </div>

        <fieldset className="space-y-3 rounded-card border border-line p-3">
          <legend className="px-1 text-body-sm font-medium text-ink">Opções de busca</legend>
          <label className="flex min-h-11 items-center gap-2 text-body-sm text-ink">
            <input
              type="checkbox"
              className="size-4 rounded border-line"
              checked={draft.uncategorized === 'true'}
              onChange={(event) => {
                const checked = event.target.checked
                setDraft((current) => ({
                  ...current,
                  uncategorized: checked ? 'true' : undefined,
                  categoryId: checked ? undefined : current.categoryId,
                }))
              }}
            />
            Somente sem categoria
          </label>
          <label className="flex min-h-11 items-center gap-2 text-body-sm text-ink">
            <input
              type="checkbox"
              className="size-4 rounded border-line"
              checked={draft.excludedFromAnalysis === 'true'}
              onChange={(event) =>
                update('excludedFromAnalysis', event.target.checked ? 'true' : undefined)
              }
            />
            Ignoradas nas análises
          </label>
          <label className="flex min-h-11 items-center gap-2 text-body-sm text-ink">
            <input
              type="checkbox"
              className="size-4 rounded border-line"
              checked={draft.prefix !== 'false'}
              onChange={(event) => update('prefix', event.target.checked ? undefined : 'false')}
            />
            Incluir prefixos (3–20 caracteres)
          </label>
        </fieldset>
      </form>
    </Drawer>
  )
}
