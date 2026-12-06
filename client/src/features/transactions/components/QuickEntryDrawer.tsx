import { useEffect, useMemo, useRef, useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, SlidersHorizontal } from 'lucide-react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import {
  accountsApi,
  categoriesApi,
  type ManualTransactionInput,
  type Transaction,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { parseMoneyInput } from '@/lib/format'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { useQueryClient } from '@tanstack/react-query'

import {
  createManualEntryDraft,
  sanitizeDraftForType,
  type ManualEntryDraft,
  type QuickEntryType,
} from '../manual-entry'
import { rememberLastAccountId, resolveLastAccountId } from '../quick-entry-preferences'
import { useManualEntrySubmission } from '../useManualEntrySubmission'
import { ManualEntryFields, type ManualEntryFieldErrors } from './ManualEntryFields'
import { ManualEntryForm } from './ManualEntryForm'

interface QuickEntryDrawerProps {
  readonly open: boolean
  readonly userId?: string
  readonly onClose: () => void
  readonly onCreated?: (transaction: Transaction, body: ManualTransactionInput) => void
}

const TYPE_LABELS: ReadonlyArray<{
  value: QuickEntryType
  label: string
  icon: typeof ArrowUpRight
}> = [
  { value: 'DEBIT', label: 'Despesa', icon: ArrowUpRight },
  { value: 'CREDIT', label: 'Receita', icon: ArrowDownLeft },
  { value: 'TRANSFER', label: 'Transferência', icon: ArrowLeftRight },
]

/**
 * Painel de lançamento sobre a tela atual.
 *
 * Carrega contas e categorias apenas na abertura, mantém o rascunho em memória e
 * oferece o formulário completo sem empilhar um segundo diálogo.
 */
export function QuickEntryDrawer({ open, userId, onClose, onCreated }: QuickEntryDrawerProps) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<ManualEntryDraft>(() => createManualEntryDraft())
  const [mode, setMode] = useState<'quick' | 'full'>('quick')
  const [fieldErrors, setFieldErrors] = useState<ManualEntryFieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const initialAccountApplied = useRef(false)
  const [initializing, setInitializing] = useState(true)

  const accountsQuery = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: accountsApi.accounts,
    enabled: open,
  })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
    enabled: open,
  })

  const accounts = useMemo(() => accountsQuery.data?.items ?? [], [accountsQuery.data])
  const activeAccounts = accounts.filter((account) => account.status === 'ACTIVE')
  const categories = (categoriesQuery.data?.items ?? []).filter((category) => category.active)

  useEffect(() => {
    if (!open || initialAccountApplied.current || !accountsQuery.data) return
    initialAccountApplied.current = true
    const remembered = resolveLastAccountId(userId, accounts)
    setDraft((current) =>
      current.accountId ? current : { ...current, accountId: remembered ?? '' },
    )
    setInitializing(false)
  }, [open, accounts, accountsQuery.data, userId])

  const submission = useManualEntrySubmission({
    onCreated: async (transaction, body) => {
      if (userId) {
        rememberLastAccountId(userId, body.accountId)
      }
      await invalidateTransactionViews(queryClient)
      onCreated?.(transaction, body)
      onClose()
    },
  })

  function updateField(key: keyof ManualEntryDraft, value: string) {
    setDraft((current) =>
      key === 'type'
        ? sanitizeDraftForType({ ...current, type: value as ManualEntryDraft['type'] })
        : { ...current, [key]: value },
    )
  }

  function validateQuickDraft(): ManualEntryFieldErrors {
    const errors: ManualEntryFieldErrors = {}
    if (!draft.accountId) errors.accountId = 'Selecione a conta.'
    if (!draft.description.trim()) errors.description = 'Informe a descrição.'
    if (draft.description.trim().length > 500) {
      errors.description = 'A descrição deve ter até 500 caracteres.'
    }
    const amount = parseMoneyInput(draft.amount)
    if (!draft.amount.trim() || !Number.isFinite(amount) || amount === 0) {
      errors.amount = 'Informe um valor diferente de zero.'
    }
    if (!draft.postedOn) errors.date = 'Informe a data.'
    if (draft.type === 'TRANSFER') {
      const origin = accounts.find((account) => account.id === draft.accountId)
      const destination = accounts.find((account) => account.id === draft.transferAccountId)
      if (!draft.transferAccountId || draft.transferAccountId === draft.accountId) {
        errors.transferAccountId = 'Selecione uma conta de destino diferente da origem.'
      } else if (
        !destination ||
        destination.status !== 'ACTIVE' ||
        (origin && destination.currency !== origin.currency)
      ) {
        errors.transferAccountId = 'Selecione uma conta de destino ativa na mesma moeda.'
      }
    }
    return errors
  }

  function submit(event: { preventDefault: () => void }) {
    event.preventDefault()
    setError(null)
    const nextErrors = validateQuickDraft()
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      return
    }
    void submission.submit(draft).catch((caught) => {
      setError(messageForFailure(caught))
    })
  }

  function retry() {
    setError(null)
    void submission.retry().catch((caught) => {
      setError(messageForFailure(caught))
    })
  }

  const isLoading = accountsQuery.isLoading || categoriesQuery.isLoading || initializing
  const hasNoActiveAccounts = accountsQuery.isSuccess && activeAccounts.length === 0
  const loadError = accountsQuery.isError || categoriesQuery.isError

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Novo lançamento"
      description={
        mode === 'quick'
          ? 'Registre sem sair da tela. A categoria é opcional.'
          : 'Formulário completo, com reembolso, chargeback e ajuste.'
      }
      width="md"
      busy={submission.pending}
      dismissible={!submission.pending}
    >
      {mode === 'full' ? (
        <div className="space-y-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setMode('quick')
              setError(null)
            }}
            leadingIcon={<SlidersHorizontal aria-hidden="true" className="size-4" />}
          >
            Voltar ao lançamento rápido
          </Button>
          <ManualEntryForm
            initialDraft={draft}
            userId={userId}
            onCreated={(transaction, body) => {
              onCreated?.(transaction, body)
              onClose()
            }}
          />
        </div>
      ) : (
        <form
          noValidate
          className="space-y-5"
          onSubmit={submit}
          aria-busy={submission.pending || undefined}
        >
          <div role="group" aria-label="Tipo de lançamento" className="grid grid-cols-3 gap-2">
            {TYPE_LABELS.map((option) => {
              const Icon = option.icon
              const selected = draft.type === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateField('type', option.value)}
                  className={[
                    'inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-control border px-2 py-2 text-caption font-semibold',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
                    selected
                      ? 'border-primary bg-primary-soft text-ink'
                      : 'border-line bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink',
                  ].join(' ')}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {option.label}
                </button>
              )
            })}
          </div>

          {isLoading ? (
            <p role="status" aria-live="polite" className="text-body-sm text-ink-muted">
              Carregando contas e categorias…
            </p>
          ) : null}

          {loadError ? (
            <Alert variant="danger" title="Não foi possível carregar os dados">
              <p>Verifique a conexão e tente novamente.</p>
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

          {hasNoActiveAccounts ? (
            <Alert variant="warning" title="Nenhuma conta ativa">
              <p>Selecione ou cadastre uma conta para registrar o lançamento.</p>
              <Link
                to="/accounts/new"
                className="mt-2 inline-block font-semibold text-action underline underline-offset-4"
              >
                Cadastrar conta
              </Link>
            </Alert>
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

          <ManualEntryFields
            idPrefix="quick-entry"
            mode="quick"
            draft={draft}
            accounts={accounts}
            categories={categories}
            errors={fieldErrors}
            onField={(key, value) => {
              setFieldErrors((current) => {
                if (key === 'amount') {
                  const next = { ...current }
                  delete next.amount
                  return next
                }
                if (key === 'description') {
                  const next = { ...current }
                  delete next.description
                  return next
                }
                if (key === 'accountId') {
                  const next = { ...current }
                  delete next.accountId
                  return next
                }
                if (key === 'transferAccountId') {
                  const next = { ...current }
                  delete next.transferAccountId
                  return next
                }
                if (key === 'postedOn') {
                  const next = { ...current }
                  delete next.date
                  return next
                }
                return current
              })
              updateField(key, value)
            }}
          />

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMode('full')}
              disabled={submission.pending}
            >
              Mais opções
            </Button>
            <Button
              type="submit"
              loading={submission.pending}
              loadingLabel="Registrando…"
              disabled={submission.pending || isLoading || hasNoActiveAccounts}
            >
              Registrar
            </Button>
          </div>
        </form>
      )}
    </Drawer>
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
