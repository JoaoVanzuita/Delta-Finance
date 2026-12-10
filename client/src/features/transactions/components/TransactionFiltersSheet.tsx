import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { Sheet, Switch } from '@/components/ui/v2'
import type { TransactionFilterState } from '@/features/transactions/filters'
import type { Account, Category, Tag } from '@/lib/api/finance'

const UNCATEGORIZED = '__uncategorized__'

/** Filtros do Extrato: conta, categoria, tag, "A confirmar" e "Não contam". */
export function TransactionFiltersSheet({
  onClose,
  value,
  accounts,
  categories,
  tags,
  onApply,
}: {
  readonly onClose: () => void
  readonly value: TransactionFilterState
  readonly accounts: readonly Account[]
  readonly categories: readonly Category[]
  readonly tags: readonly Tag[]
  readonly onApply: (filters: TransactionFilterState) => void
}) {
  const [draft, setDraft] = useState(value)

  function apply() {
    onApply(draft)
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Filtros"
      footer={
        <div className="flex justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onApply({
                ...value,
                accountId: undefined,
                categoryId: undefined,
                uncategorized: undefined,
                tagId: undefined,
                toConfirm: undefined,
                excludedFromAnalysis: undefined,
              })
              onClose()
            }}
          >
            Limpar
          </Button>
          <Button type="button" onClick={apply}>
            Aplicar
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field id="filter-account" label="Conta">
          <Select
            id="filter-account"
            value={draft.accountId ?? ''}
            onChange={(event) =>
              setDraft((current) => ({ ...current, accountId: event.target.value || undefined }))
            }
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
            value={draft.uncategorized === 'true' ? UNCATEGORIZED : (draft.categoryId ?? '')}
            onChange={(event) => {
              const next = event.target.value
              setDraft((current) => ({
                ...current,
                categoryId: next && next !== UNCATEGORIZED ? next : undefined,
                uncategorized: next === UNCATEGORIZED ? 'true' : undefined,
              }))
            }}
          >
            <option value="">Todas</option>
            <option value={UNCATEGORIZED}>Sem categoria</option>
            {categories
              .filter((category) => category.active || category.id === draft.categoryId)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field id="filter-tag" label="Tag">
          <Select
            id="filter-tag"
            value={draft.tagId ?? ''}
            onChange={(event) =>
              setDraft((current) => ({ ...current, tagId: event.target.value || undefined }))
            }
          >
            <option value="">Todas</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
                {tag.archivedAt ? ' (arquivada)' : ''}
              </option>
            ))}
          </Select>
        </Field>
        <Switch
          label="A confirmar"
          checked={draft.toConfirm === 'true'}
          onCheckedChange={(checked) =>
            setDraft((current) => ({ ...current, toConfirm: checked ? 'true' : undefined }))
          }
        />
        <Switch
          label="Não contam"
          description="Fora dos gastos: transferências entre suas contas e o que você retirou."
          checked={draft.excludedFromAnalysis === 'true'}
          onCheckedChange={(checked) =>
            setDraft((current) => ({
              ...current,
              excludedFromAnalysis: checked ? 'true' : undefined,
            }))
          }
        />
      </div>
    </Sheet>
  )
}
