import { useState } from 'react'

import type { ManualTransactionInput } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { normalizeMoneyInput, parseMoneyInput, todayIsoDate } from '@/lib/format'

/**
 * Estado e regras compartilhados pelo lançamento rápido e pelo formulário completo.
 *
 * O corpo é construído uma única vez a partir do rascunho normalizado. A chave de
 * intenção fica em memória e nunca é persistida.
 */

export const MANUAL_TYPE_OPTIONS = [
  { value: 'CREDIT', label: 'Receita' },
  { value: 'DEBIT', label: 'Despesa' },
  { value: 'TRANSFER', label: 'Transferência entre contas' },
  { value: 'REFUND', label: 'Reembolso' },
  { value: 'CHARGEBACK', label: 'Chargeback' },
  { value: 'ADJUSTMENT', label: 'Ajuste' },
] as const

export type ManualType = (typeof MANUAL_TYPE_OPTIONS)[number]['value']

export const QUICK_ENTRY_TYPES = ['DEBIT', 'CREDIT', 'TRANSFER'] as const
export type QuickEntryType = (typeof QUICK_ENTRY_TYPES)[number]

export interface ManualEntryDraft {
  type: ManualType
  accountId: string
  transferAccountId: string
  relatedTransactionId: string
  categoryId: string
  amount: string
  postedOn: string
  description: string
  adjustmentReason: string
  notes: string
}

export const MAX_DESCRIPTION_LENGTH = 500
export const MAX_NOTES_LENGTH = 2000
export const MAX_ADJUSTMENT_REASON_LENGTH = 500

export function today(): string {
  return todayIsoDate()
}

export function createManualEntryDraft(initial: Partial<ManualEntryDraft> = {}): ManualEntryDraft {
  return {
    type: initial.type ?? 'DEBIT',
    accountId: initial.accountId ?? '',
    transferAccountId: initial.transferAccountId ?? '',
    relatedTransactionId: initial.relatedTransactionId ?? '',
    categoryId: initial.categoryId ?? '',
    amount: initial.amount ?? '',
    postedOn: initial.postedOn ?? today(),
    description: initial.description ?? '',
    adjustmentReason: initial.adjustmentReason ?? '',
    notes: initial.notes ?? '',
  }
}

/** Remove campos que não pertencem ao tipo escolhido. */
export function sanitizeDraftForType(draft: ManualEntryDraft): ManualEntryDraft {
  return {
    ...draft,
    transferAccountId: draft.type === 'TRANSFER' ? draft.transferAccountId : '',
    relatedTransactionId:
      draft.type === 'REFUND' || draft.type === 'CHARGEBACK' ? draft.relatedTransactionId : '',
    adjustmentReason: draft.type === 'ADJUSTMENT' ? draft.adjustmentReason : '',
  }
}

export function useManualEntryDraft(initial: Partial<ManualEntryDraft> = {}) {
  const [draft, setDraft] = useState<ManualEntryDraft>(() => createManualEntryDraft(initial))

  function setField<K extends keyof ManualEntryDraft>(key: K, value: ManualEntryDraft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function patch(next: Partial<ManualEntryDraft>): void {
    setDraft((current) => ({ ...current, ...next }))
  }

  function changeType(type: ManualType): void {
    setDraft((current) => sanitizeDraftForType({ ...current, type }))
  }

  return { draft, setDraft, setField, patch, changeType }
}

export interface DraftValidationOptions {
  readonly accounts?: ReadonlyArray<{
    readonly id: string
    readonly currency: string
    readonly status?: string
  }>
}

/** Validação de domínio usada antes de qualquer POST. */
export function validateDraft(
  draft: ManualEntryDraft,
  options: DraftValidationOptions = {},
): string | null {
  if (!draft.accountId) {
    return 'Selecione a conta.'
  }
  if (!draft.description.trim()) {
    return 'Informe a descrição.'
  }
  if (draft.description.trim().length > MAX_DESCRIPTION_LENGTH) {
    return `A descrição deve ter até ${MAX_DESCRIPTION_LENGTH} caracteres.`
  }
  const parsedAmount = parseMoneyInput(draft.amount)
  if (!draft.amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount === 0) {
    return 'Informe um valor diferente de zero.'
  }
  if (draft.type === 'TRANSFER') {
    if (!draft.transferAccountId || draft.transferAccountId === draft.accountId) {
      return 'Selecione uma conta de destino diferente da origem.'
    }
    const accounts = options.accounts
    if (accounts) {
      const origin = accounts.find((account) => account.id === draft.accountId)
      const destination = accounts.find((account) => account.id === draft.transferAccountId)
      if (
        origin &&
        destination &&
        (origin.currency !== destination.currency || destination.status !== 'ACTIVE')
      ) {
        return 'Selecione uma conta de destino ativa na mesma moeda.'
      }
    }
  }
  if (draft.type === 'ADJUSTMENT' && !draft.adjustmentReason.trim()) {
    return 'Informe o motivo do ajuste.'
  }
  if (
    draft.type === 'ADJUSTMENT' &&
    draft.adjustmentReason.trim().length > MAX_ADJUSTMENT_REASON_LENGTH
  ) {
    return `O motivo do ajuste deve ter até ${MAX_ADJUSTMENT_REASON_LENGTH} caracteres.`
  }
  if (draft.notes.trim().length > MAX_NOTES_LENGTH) {
    return `As observações devem ter até ${MAX_NOTES_LENGTH} caracteres.`
  }
  if (!draft.postedOn) {
    return 'Informe a data.'
  }
  return null
}

/** Corpo tipado e normalizado enviado a `POST /transactions`. */
export function buildManualEntryInput(draft: ManualEntryDraft): ManualTransactionInput {
  return {
    accountId: draft.accountId,
    type: draft.type,
    postedOn: draft.postedOn,
    amount: normalizeMoneyInput(draft.amount),
    description: draft.description.trim(),
    categoryId: draft.categoryId || undefined,
    transferAccountId: draft.type === 'TRANSFER' ? draft.transferAccountId : undefined,
    relatedTransactionId:
      draft.type === 'REFUND' || draft.type === 'CHARGEBACK'
        ? draft.relatedTransactionId || undefined
        : undefined,
    adjustmentReason:
      draft.type === 'ADJUSTMENT' ? draft.adjustmentReason.trim() || undefined : undefined,
    notes: draft.notes.trim() || undefined,
  }
}

export interface ManualEntryIntent {
  readonly key: string
  readonly body: ManualTransactionInput
}

export function sameManualEntryBody(
  left: ManualTransactionInput,
  right: ManualTransactionInput,
): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

/**
 * Falha em que a gravação pode ter ocorrido: preserva a intenção para repetir o
 * mesmo par chave/corpo. Erros definitivos permitem corrigir com nova chave.
 */
export function isUncertainFailure(error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.code === 'IDEMPOTENCY_IN_PROGRESS') return true
    if (typeof error.status === 'number' && error.status >= 500) return true
    return error.status === 0
  }
  return true
}

const DIRECTION_BY_TYPE = { DEBIT: 'OUT', CREDIT: 'IN', TRANSFER: 'TRANSFER' } as const

/** Corpo do lançamento rápido: envia `direction` (R9) em vez do tipo legado. */
export function buildQuickEntryInput(draft: ManualEntryDraft): ManualTransactionInput {
  const { type: _legacyType, ...body } = buildManualEntryInput(draft)
  const direction = DIRECTION_BY_TYPE[draft.type as keyof typeof DIRECTION_BY_TYPE] ?? 'OUT'
  return { ...body, direction }
}
