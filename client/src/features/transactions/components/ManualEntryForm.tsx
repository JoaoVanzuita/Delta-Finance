import {
  accountsApi,
  categoriesApi,
  transactionsApi,
  type ManualTransactionInput,
  type Transaction,
} from '@/lib/api/finance'
import { useState } from 'react'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronDown, Info } from 'lucide-react'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ApiError } from '@/lib/api/problem'
import { formatMoney, parseMoneyInput } from '@/lib/format'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

import {
  createManualEntryDraft,
  MANUAL_TYPE_OPTIONS,
  validateDraft,
  type ManualEntryDraft,
  type ManualType,
} from '../manual-entry'
import { rememberLastAccountId } from '../quick-entry-preferences'
import { useManualEntrySubmission } from '../useManualEntrySubmission'
import { ManualEntryFields } from './ManualEntryFields'

interface ManualEntryFormProps {
  readonly initialType?: ManualType
  readonly initialAccountId?: string
  /** Rascunho preservado ao expandir o lançamento rápido. */
  readonly initialDraft?: Partial<ManualEntryDraft>
  /** Titular autenticado, usado apenas para a preferência local da última conta. */
  readonly userId?: string
  readonly onCreated?: (transaction: Transaction, body: ManualTransactionInput) => void
}

/**
 * Formulário de lançamento manual.
 *
 * O tipo vem primeiro e define o efeito esperado. Campos condicionais aparecem só
 * quando aplicáveis; observações ficam em divulgação progressiva. A semântica dos
 * tipos e o sinal do valor não são alterados.
 */
export function ManualEntryForm({
  initialType = 'DEBIT',
  initialAccountId,
  initialDraft,
  userId,
  onCreated,
}: ManualEntryFormProps) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<ManualEntryDraft>(() =>
    createManualEntryDraft({
      ...initialDraft,
      type: initialDraft?.type ?? initialType,
      accountId: initialDraft?.accountId ?? initialAccountId ?? '',
    }),
  )
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const needsOriginal = draft.type === 'REFUND' || draft.type === 'CHARGEBACK'
  const isAdjustment = draft.type === 'ADJUSTMENT'

  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const transactionsQuery = useQuery({
    queryKey: queryKeys.transactionRefundOriginals(draft.accountId),
    queryFn: () =>
      transactionsApi.transactions({
        limit: 100,
        accountId: draft.accountId,
        type: 'DEBIT',
        status: 'POSTED',
      }),
    enabled: needsOriginal && Boolean(draft.accountId),
  })

  const accounts = accountsQuery.data?.items ?? []
  const categories = (categoriesQuery.data?.items ?? []).filter((category) => category.active)
  const originCandidates = transactionsQuery.data?.items ?? []
  const parsedAmount = parseMoneyInput(draft.amount)
  const validAmount = draft.amount.trim() && Number.isFinite(parsedAmount) ? parsedAmount : null
  const amountPreview = draft.amount.trim().startsWith('-')
    ? draft.amount.trim().slice(1)
    : draft.amount.trim()

  function updateField(key: keyof ManualEntryDraft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const submission = useManualEntrySubmission({
    onCreated: async (transaction, body) => {
      setMessage('Lançamento registrado.')
      setError(null)
      setDraft((current) => ({
        ...current,
        amount: '',
        description: '',
        notes: '',
        adjustmentReason: '',
        relatedTransactionId: '',
      }))
      if (userId) {
        rememberLastAccountId(userId, body.accountId)
      }
      await invalidateTransactionViews(queryClient)
      onCreated?.(transaction, body)
    },
  })

  function submit(event?: { preventDefault: () => void }) {
    event?.preventDefault()
    setError(null)
    setMessage(null)
    const validationError = validateDraft(draft)
    if (validationError) {
      setError(validationError)
      return
    }
    void submission.submit(draft).catch((caught) => {
      setMessage(null)
      setError(
        caught instanceof ApiError ? caught.message : 'Não foi possível registrar o lançamento.',
      )
    })
  }

  function retry() {
    setError(null)
    setMessage(null)
    void submission.retry().catch((caught) => {
      setError(
        caught instanceof ApiError ? caught.message : 'Não foi possível registrar o lançamento.',
      )
    })
  }

  const effect = expectedEffect(draft.type, validAmount)

  return (
    <form noValidate className="space-y-5" onSubmit={submit}>
      {message ? (
        <Alert variant="success" role="status">
          {message}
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

      <Card className="space-y-4 p-5 sm:p-6">
        <div>
          <p className="overline text-ink-muted">Primeiro passo</p>
          <h2 className="mt-1 text-section-title font-semibold text-ink">Tipo de movimentação</h2>
        </div>
        <Field id="manual-entry-type" label="Tipo">
          <Select
            id="manual-entry-type"
            value={draft.type}
            onChange={(event) => {
              const type = event.target.value as ManualType
              setDraft((current) => ({
                ...current,
                type,
                transferAccountId: type === 'TRANSFER' ? current.transferAccountId : '',
                relatedTransactionId:
                  type === 'REFUND' || type === 'CHARGEBACK' ? current.relatedTransactionId : '',
                adjustmentReason: type === 'ADJUSTMENT' ? current.adjustmentReason : '',
              }))
            }}
          >
            {MANUAL_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>

        <div className="flex items-start gap-3 rounded-control border border-primary/25 bg-primary-soft p-3">
          {effect.icon}
          <div>
            <p className="text-body-sm font-semibold text-ink">{effect.label}</p>
            <p className="text-caption text-ink-muted">
              {effect.description}
              {validAmount !== null && effect.kind !== 'transfer'
                ? ` Valor: ${formatMoney(amountPreview, 'BRL')}.`
                : ''}
            </p>
          </div>
        </div>
      </Card>

      <Card className="space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="text-section-title font-semibold text-ink">Dados da movimentação</h2>
        </div>

        <ManualEntryFields
          idPrefix="manual-entry"
          mode="full"
          draft={draft}
          accounts={accounts}
          categories={categories}
          onField={updateField}
          onAccountChange={() => updateField('relatedTransactionId', '')}
        />

        {needsOriginal ? (
          <Field
            id="manual-entry-original"
            label="Transação original"
            hint="Opcional. O vínculo permite reembolso parcial e limita a redução ao valor da despesa original."
          >
            <Select
              id="manual-entry-original"
              value={draft.relatedTransactionId}
              onChange={(event) => updateField('relatedTransactionId', event.target.value)}
            >
              <option value="">Correspondência automática</option>
              {originCandidates.map((transaction) => (
                <option key={transaction.id} value={transaction.id}>
                  {transaction.description ?? transaction.id} · {transaction.postedOn}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        {isAdjustment ? (
          <Field
            id="manual-entry-adjustment-reason"
            label="Motivo do ajuste"
            hint="O motivo fica registrado para auditoria."
          >
            <Input
              id="manual-entry-adjustment-reason"
              type="text"
              value={draft.adjustmentReason}
              onChange={(event) => updateField('adjustmentReason', event.target.value)}
              maxLength={500}
            />
          </Field>
        ) : null}
      </Card>

      <details className="group rounded-card border border-line bg-surface">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-5 py-3 text-body-sm font-semibold text-ink marker:content-none">
          <span className="inline-flex items-center gap-2">
            <Info aria-hidden="true" className="size-4 text-ink-muted" />
            Observações
          </span>
          <span className="inline-flex items-center gap-1 text-caption font-normal text-ink-muted">
            Opcional
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform group-open:rotate-180"
            />
          </span>
        </summary>
        <div className="border-t border-line p-5">
          <Field id="manual-entry-notes" label="Observações">
            <Textarea
              id="manual-entry-notes"
              value={draft.notes}
              onChange={(event) => updateField('notes', event.target.value)}
              maxLength={2000}
              rows={3}
            />
          </Field>
        </div>
      </details>

      <Button
        type="submit"
        loading={submission.pending}
        loadingLabel="Registrando…"
        disabled={submission.pending}
      >
        Registrar lançamento
      </Button>
    </form>
  )
}

function expectedEffect(type: ManualType, amount: number | null) {
  if (type === 'TRANSFER') {
    return {
      kind: 'transfer' as const,
      label: 'Transferência',
      description: 'Sai de uma conta e entra em outra; não altera receitas ou despesas.',
      icon: <ArrowLeftRight aria-hidden="true" className="size-5 text-primary" />,
    }
  }
  if (type === 'CREDIT' || type === 'REFUND' || type === 'CHARGEBACK') {
    return {
      kind: 'income' as const,
      label: 'Entrada',
      description:
        'Aumenta o saldo da conta e pode compor receitas ou reduzir despesas vinculadas.',
      icon: <ArrowDownLeft aria-hidden="true" className="size-5 text-income" />,
    }
  }
  if (type === 'ADJUSTMENT' && amount !== null && amount > 0) {
    return {
      kind: 'income' as const,
      label: 'Entrada por ajuste',
      description: 'Ajuste positivo com motivo explícito.',
      icon: <ArrowDownLeft aria-hidden="true" className="size-5 text-income" />,
    }
  }
  return {
    kind: 'expense' as const,
    label: 'Saída',
    description: 'Reduz o saldo da conta e pode compor despesas.',
    icon: <ArrowUpRight aria-hidden="true" className="size-5 text-expense" />,
  }
}
