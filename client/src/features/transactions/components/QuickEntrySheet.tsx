import { useEffect, useMemo, useRef, useState } from 'react'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  AmountInput,
  digitsToDecimal,
  ListRow,
  Money,
  NumericKeypad,
  SegmentedControl,
  Sheet,
} from '@/components/ui/v2'
import { categoryVisual } from '@/features/categories/visuals'
import {
  accountsApi,
  categoriesApi,
  type ManualTransactionInput,
  type Transaction,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { useMediaQuery } from '@/lib/useMediaQuery'

import {
  buildQuickEntryInput,
  createManualEntryDraft,
  sanitizeDraftForType,
  type ManualEntryDraft,
  type QuickEntryType,
} from '../manual-entry'
import { rememberLastAccountId, resolveLastAccountId } from '../quick-entry-preferences'
import { useManualEntrySubmission } from '../useManualEntrySubmission'

interface QuickEntrySheetProps {
  readonly userId?: string
  readonly onClose: () => void
  readonly onCreated?: (transaction: Transaction, body: ManualTransactionInput) => void
}

const SEGMENTS: ReadonlyArray<{ value: QuickEntryType; label: string }> = [
  { value: 'DEBIT', label: 'Saída' },
  { value: 'CREDIT', label: 'Entrada' },
  { value: 'TRANSFER', label: 'Transferência' },
]

const DEFAULT_DESCRIPTION: Record<QuickEntryType, string> = {
  DEBIT: 'Saída',
  CREDIT: 'Entrada',
  TRANSFER: 'Transferência',
}

/**
 * "+" do Extrato (F31): teclado numérico primeiro, Saída/Entrada/Transferência, categoria em
 * grade de ícones e "Mais opções" só para data e notas. O corpo vai com `direction`.
 */
export function QuickEntrySheet({ userId, onClose, onCreated }: QuickEntrySheetProps) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<ManualEntryDraft>(() => createManualEntryDraft())
  const [digits, setDigits] = useState('')
  const [more, setMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const accountApplied = useRef(false)
  const amountRef = useRef<HTMLInputElement>(null)
  const touch = useMediaQuery('(pointer: coarse)', false)

  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const accounts = useMemo(() => accountsQuery.data?.items ?? [], [accountsQuery.data])
  const activeAccounts = accounts.filter((account) => account.status === 'ACTIVE')
  const kind = draft.type === 'CREDIT' ? 'INCOME' : 'EXPENSE'
  const categories = (categoriesQuery.data?.items ?? []).filter(
    (category) => category.active && category.kind === kind,
  )

  useEffect(() => {
    if (accountApplied.current || !accountsQuery.data) return
    accountApplied.current = true
    const remembered = resolveLastAccountId(userId, accounts)
    setDraft((current) =>
      current.accountId ? current : { ...current, accountId: remembered ?? '' },
    )
  }, [accounts, accountsQuery.data, userId])

  const submission = useManualEntrySubmission({
    onCreated: async (transaction, body) => {
      if (userId) rememberLastAccountId(userId, body.accountId)
      await invalidateTransactionViews(queryClient)
      onCreated?.(transaction, body)
      onClose()
    },
  })

  function patch(next: Partial<ManualEntryDraft>) {
    setFieldError(null)
    setDraft((current) => ({ ...current, ...next }))
  }

  function changeType(type: QuickEntryType) {
    setFieldError(null)
    setDraft((current) => sanitizeDraftForType({ ...current, type, categoryId: '' }))
  }

  function changeDigits(next: string) {
    setDigits(next)
    patch({ amount: next ? digitsToDecimal(next) : '' })
  }

  function validate(): string | null {
    if (!digits || Number(digitsToDecimal(digits)) === 0) return 'Digite um valor.'
    if (!draft.accountId) return 'Escolha a conta.'
    if (draft.type === 'TRANSFER') {
      const origin = accounts.find((account) => account.id === draft.accountId)
      const destination = accounts.find((account) => account.id === draft.transferAccountId)
      if (!destination || destination.id === draft.accountId) {
        return 'Escolha uma conta de destino diferente da origem.'
      }
      if (destination.status !== 'ACTIVE' || (origin && destination.currency !== origin.currency)) {
        return 'Escolha uma conta de destino ativa na mesma moeda.'
      }
    }
    return null
  }

  function build(current: ManualEntryDraft): ManualTransactionInput {
    const category = categories.find((item) => item.id === current.categoryId)
    return buildQuickEntryInput({
      ...current,
      description:
        current.description.trim() ||
        category?.name ||
        DEFAULT_DESCRIPTION[current.type as QuickEntryType],
    })
  }

  function submit(event: { preventDefault: () => void }) {
    event.preventDefault()
    setError(null)
    const problem = validate()
    setFieldError(problem)
    if (problem) return
    void submission.submit(draft, build).catch((caught) => setError(messageForFailure(caught)))
  }

  function retry() {
    setError(null)
    void submission.retry().catch((caught) => setError(messageForFailure(caught)))
  }

  const loading = accountsQuery.isLoading || categoriesQuery.isLoading
  const noAccounts = accountsQuery.isSuccess && activeAccounts.length === 0
  const loadError = accountsQuery.isError || categoriesQuery.isError
  const origin = activeAccounts
  const tone = draft.type === 'CREDIT' ? 'income' : 'ink'

  return (
    <Sheet
      open
      onClose={onClose}
      title="Novo lançamento"
      size="sm"
      initialFocusRef={amountRef}
      busy={submission.pending}
      dismissible={!submission.pending}
      footer={
        <Button
          type="submit"
          form="quick-entry-form"
          className="w-full"
          loading={submission.pending}
          loadingLabel="Registrando…"
          disabled={submission.pending || loading || noAccounts}
        >
          Registrar
        </Button>
      }
    >
      <form
        id="quick-entry-form"
        noValidate
        className="space-y-4"
        onSubmit={submit}
        aria-busy={submission.pending || undefined}
      >
        <SegmentedControl
          label="Tipo de lançamento"
          width="fill"
          options={SEGMENTS}
          value={draft.type as QuickEntryType}
          onChange={changeType}
        />

        {touch ? (
          <>
            <div className="text-center" aria-live="polite">
              <Money
                value={digits ? digitsToDecimal(digits) : '0'}
                size="hero"
                reveal
                tone={tone}
                className="text-figure"
              />
            </div>
            <NumericKeypad value={digits} onChange={changeDigits} className="px-0" />
          </>
        ) : (
          <AmountInput
            digits={digits}
            onChange={changeDigits}
            tone={tone}
            label="Valor"
            inputRef={amountRef}
          />
        )}

        {loadError ? (
          <Alert variant="danger" title="Não foi possível carregar os dados">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-2 min-h-11"
              onClick={() => {
                void accountsQuery.refetch()
                void categoriesQuery.refetch()
              }}
            >
              Tentar novamente
            </Button>
          </Alert>
        ) : null}

        {noAccounts ? (
          <Alert variant="warning" title="Nenhuma conta ativa">
            <Link to="/accounts/new" className="font-medium text-primary underline">
              Cadastrar conta
            </Link>
          </Alert>
        ) : null}

        <Field id="quick-entry-account" label={draft.type === 'TRANSFER' ? 'De' : 'Conta'}>
          <Select
            id="quick-entry-account"
            value={draft.accountId}
            onChange={(event) => patch({ accountId: event.target.value })}
          >
            <option value="">Escolha</option>
            {origin.map((account) => (
              <option key={account.id} value={account.id}>
                {account.alias ?? account.institutionName ?? account.id}
              </option>
            ))}
          </Select>
        </Field>

        {draft.type === 'TRANSFER' ? (
          <Field id="quick-entry-destination" label="Para">
            <Select
              id="quick-entry-destination"
              value={draft.transferAccountId}
              onChange={(event) => patch({ transferAccountId: event.target.value })}
            >
              <option value="">Escolha</option>
              {origin
                .filter((account) => account.id !== draft.accountId)
                .map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.alias ?? account.institutionName ?? account.id}
                  </option>
                ))}
            </Select>
          </Field>
        ) : (
          <fieldset>
            <legend className="mb-2 text-copy font-medium text-ink">Categoria</legend>
            <div className="grid grid-cols-4 gap-2">
              {categories.map((category) => {
                const Icon = categoryVisual({ id: category.id, name: category.name }).icon
                const selected = draft.categoryId === category.id
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => patch({ categoryId: selected ? '' : category.id })}
                    className={[
                      'flex min-h-16 flex-col items-center justify-center gap-1 rounded-tile px-1 py-2 text-center text-tiny leading-tight',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
                      selected
                        ? 'bg-primary-soft font-semibold text-ink'
                        : 'bg-canvas text-ink-muted hover:text-ink',
                    ].join(' ')}
                  >
                    <Icon aria-hidden="true" className="size-5" />
                    <span className="line-clamp-2">{category.name}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>
        )}

        <div>
          <ul>
            <ListRow
              title="Mais opções"
              chevron
              expanded={more}
              onClick={() => setMore((open) => !open)}
              ariaLabel="Mais opções"
            />
          </ul>
          {more ? (
            <div className="space-y-3">
              <Field id="quick-entry-date" label="Data">
                <Input
                  id="quick-entry-date"
                  type="date"
                  value={draft.postedOn}
                  onChange={(event) => patch({ postedOn: event.target.value })}
                />
              </Field>
              <Field id="quick-entry-notes" label="Notas">
                <Textarea
                  id="quick-entry-notes"
                  rows={2}
                  value={draft.notes}
                  onChange={(event) => patch({ notes: event.target.value })}
                />
              </Field>
              <Link
                to="/transactions/new"
                onClick={onClose}
                className="text-secondary text-primary"
              >
                Reembolso, chargeback ou ajuste
              </Link>
            </div>
          ) : null}
        </div>

        {fieldError ? (
          <p role="alert" className="text-copy text-danger">
            {fieldError}
          </p>
        ) : null}
        {error ? (
          <Alert variant="danger" role="alert">
            {error}
            {submission.uncertain ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-2 min-h-11"
                onClick={retry}
                loading={submission.pending}
                loadingLabel="Tentando novamente…"
              >
                Repetir envio
              </Button>
            ) : null}
          </Alert>
        ) : null}
      </form>
    </Sheet>
  )
}

function messageForFailure(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return 'A resposta não chegou. O lançamento pode ter sido registrado; repita o envio para confirmar sem duplicar.'
    }
    return error.message
  }
  return 'Não foi possível registrar o lançamento.'
}
