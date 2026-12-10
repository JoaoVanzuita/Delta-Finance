import { useRef, useState } from 'react'

import { useMutation } from '@tanstack/react-query'

import { newIdempotencyKey } from '@/lib/api/client'
import { transactionsApi, type ManualTransactionInput, type Transaction } from '@/lib/api/finance'

import {
  buildManualEntryInput,
  isUncertainFailure,
  sameManualEntryBody,
  type ManualEntryDraft,
  type ManualEntryIntent,
} from './manual-entry'

interface SubmissionOptions {
  readonly onCreated?: (
    transaction: Transaction,
    body: ManualTransactionInput,
  ) => void | Promise<void>
}

/**
 * Envio de uma intenção de lançamento.
 *
 * O mesmo par chave/corpo é reutilizado apenas enquanto a resposta é incerta;
 * após sucesso ou erro definitivo, a próxima submissão gera nova chave.
 */
export function useManualEntrySubmission(options: SubmissionOptions = {}) {
  const [intent, setIntent] = useState<ManualEntryIntent | null>(null)
  const [uncertain, setUncertain] = useState(false)
  const inFlight = useRef(false)

  const mutation = useMutation({
    mutationFn: (next: ManualEntryIntent) => transactionsApi.createTransaction(next.body, next.key),
  })

  async function run(next: ManualEntryIntent): Promise<Transaction | null> {
    if (inFlight.current) {
      return null
    }
    inFlight.current = true
    try {
      const transaction = await mutation.mutateAsync(next)
      setIntent(null)
      setUncertain(false)
      await options.onCreated?.(transaction, next.body)
      return transaction
    } catch (error) {
      if (isUncertainFailure(error)) {
        setIntent(next)
        setUncertain(true)
      } else {
        setIntent(null)
        setUncertain(false)
      }
      throw error
    } finally {
      inFlight.current = false
    }
  }

  async function submit(
    draft: ManualEntryDraft,
    build: (draft: ManualEntryDraft) => ManualTransactionInput = buildManualEntryInput,
  ): Promise<Transaction | null> {
    const body = build(draft)
    const reuse = intent !== null && uncertain && sameManualEntryBody(intent.body, body)
    const next = reuse && intent ? intent : { key: newIdempotencyKey(), body }
    setIntent(next)
    return run(next)
  }

  async function retry(): Promise<Transaction | null> {
    if (!intent) {
      return null
    }
    return run(intent)
  }

  function reset(): void {
    setIntent(null)
    setUncertain(false)
  }

  return {
    submit,
    retry,
    reset,
    intent,
    uncertain,
    pending: mutation.isPending,
  }
}
