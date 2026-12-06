import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { useValueVisibility } from '@/features/dashboard/visibility'
import {
  recurringApi,
  type RecurringCandidate,
  type RecurringImpact,
  type RecurringMode,
  type RecurringOccurrence,
  type RecurringPreview,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { formatDate } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { DIVERGENCES, errorMessage, NO_DESCRIPTION, OCCURRENCE_STATES } from '../labels'
import { useIntentKey } from '../useIntentKey'
import { AgendaFeedback } from './AgendaFeedback'
import { ImpactSummary } from './ImpactSummary'
import { OccurrenceAmount } from './OccurrenceRow'
import { TransactionRecord } from './TransactionRecord'

export interface MatchReviewProps {
  readonly occurrenceId: string
  readonly onClose: () => void
  readonly onConfirmed: (impact: RecurringImpact) => void
  readonly onSourcePurged: () => void
}

export function MatchReview(props: MatchReviewProps) {
  const query = useQuery({
    queryKey: queryKeys.recurringOccurrence(props.occurrenceId),
    queryFn: () => recurringApi.occurrence(props.occurrenceId),
  })
  if (!query.data) {
    return (
      <Dialog open onClose={props.onClose} title="Procurar no extrato">
        <AgendaFeedback
          loading={query.isPending}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      </Dialog>
    )
  }
  return <Review {...props} occurrence={query.data.occurrence} />
}

function shift(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

function Review({
  occurrence,
  onClose,
  onConfirmed,
  onSourcePurged,
}: MatchReviewProps & { readonly occurrence: RecurringOccurrence }) {
  const queryClient = useQueryClient()
  const intentKey = useIntentKey()
  // Sem valor previsto não há referência para sugerir: a procura começa manual.
  const [mode, setMode] = useState<RecurringMode>(
    occurrence.amount == null ? 'MANUAL' : 'SUGGESTED',
  )
  const [range, setRange] = useState({
    from: shift(occurrence.expectedOn, -15),
    to: shift(occurrence.expectedOn, 15),
  })
  const [searched, setSearched] = useState<{ from: string; to: string } | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [preview, setPreview] = useState<RecurringPreview | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  // Na revisão o foco fica na saída segura: confirmar exige um gesto próprio.
  useEffect(() => {
    if (preview) cancelRef.current?.focus()
  }, [preview])

  const search = mode === 'SUGGESTED' ? { mode } : { mode, ...searched }
  const candidates = useInfiniteQuery({
    queryKey: queryKeys.recurringCandidates(occurrence.id, search),
    queryFn: ({ pageParam }) =>
      recurringApi.candidates(occurrence.id, { ...search, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: mode === 'SUGGESTED' || searched != null,
  })
  const items = candidates.data?.pages.flatMap((page) => page.items) ?? []
  const extract = candidates.data?.pages[0]?.extract

  function handleError(error: unknown) {
    if (!(error instanceof ApiError)) {
      setNotice(errorMessage(error))
    } else if (error.code === 'RECURRING_RECEIPT_REVOKED') {
      onSourcePurged()
    } else if (error.code === 'RECURRING_REVIEW_CHANGED') {
      setNotice('Os valores da revisão mudaram. Confira a nova prévia.')
      if (selected) previewMutation.mutate(selected)
    } else if (error.code === 'RECURRING_MATCH_CONFLICT' || error.status === 404) {
      setNotice(
        error.status === 404
          ? `Este lançamento saiu do extrato. Escolha outro para ${occurrence.name}.`
          : 'Este lançamento já está associado. Escolha outro no extrato.',
      )
      setPreview(null)
      setSelected(null)
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurring })
    } else {
      setNotice(errorMessage(error))
    }
  }

  const previewMutation = useMutation({
    mutationFn: (transactionId: string) => recurringApi.preview(occurrence.id, transactionId, mode),
    onSuccess: setPreview,
    onError: (error) => {
      setPreview(null)
      handleError(error)
    },
  })

  const confirm = useMutation({
    mutationFn: (reviewed: RecurringPreview) =>
      recurringApi.confirm(
        occurrence.id,
        {
          transactionId: reviewed.transaction.id,
          mode: reviewed.mode,
          reviewToken: reviewed.reviewToken,
        },
        intentKey(reviewed.reviewToken),
      ),
    onSuccess: async (outcome) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.recurring })
      onConfirmed(outcome.impact)
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurring })
      handleError(error)
    },
  })

  const ignore = useMutation({
    mutationFn: (transactionId: string) =>
      recurringApi.ignore(
        occurrence.id,
        transactionId,
        occurrence.version,
        intentKey(`ignore/${occurrence.id}/${transactionId}/${occurrence.version}`),
      ),
    onSuccess: (_, transactionId) => {
      if (selected === transactionId) setSelected(null)
    },
    onError: handleError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.recurring }),
  })

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    setSelected(null)
    setNotice(null)
    setSearched(range)
  }

  const empty = candidates.isSuccess && items.length === 0

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      busy={confirm.isPending}
      title={preview ? 'Revisar associação' : 'Procurar no extrato'}
      footer={
        <>
          <Button ref={cancelRef} type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          {preview ? (
            <Button
              key="confirm"
              type="button"
              disabled={confirm.isPending}
              onClick={() => confirm.mutate(preview)}
            >
              Confirmar associação
            </Button>
          ) : (
            <Button
              key="preview"
              type="button"
              disabled={!selected || previewMutation.isPending}
              onClick={() => {
                if (!selected) return
                setNotice(null)
                previewMutation.mutate(selected)
              }}
            >
              Ver prévia
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {notice ? <Alert variant="warning">{notice}</Alert> : null}
        <section
          aria-label="Conta fixa"
          className="rounded-card border border-line p-3 text-body-sm"
        >
          <h3 className="font-semibold text-ink">{occurrence.name}</h3>
          <div className="flex flex-wrap items-center gap-3">
            <Badge>{OCCURRENCE_STATES[occurrence.state]}</Badge>
            <time dateTime={occurrence.expectedOn}>{formatDate(occurrence.expectedOn)}</time>
            <OccurrenceAmount occurrence={occurrence} />
          </div>
        </section>

        {preview ? (
          <>
            <TransactionRecord transaction={preview.transaction} />
            <ImpactSummary impact={preview.impact} />
          </>
        ) : (
          <>
            <AgendaFeedback
              loading={candidates.isLoading}
              error={candidates.error}
              updateFailed={extract?.updateFailed}
              onRetry={() => void candidates.refetch()}
            />
            {mode === 'MANUAL' ? (
              <form onSubmit={submitSearch} className="flex flex-wrap items-end gap-3">
                <Field id="match-from" label="De">
                  <Input
                    id="match-from"
                    type="date"
                    required
                    value={range.from}
                    onChange={(event) => setRange({ ...range, from: event.target.value })}
                  />
                </Field>
                <Field id="match-to" label="Até">
                  <Input
                    id="match-to"
                    type="date"
                    required
                    value={range.to}
                    onChange={(event) => setRange({ ...range, to: event.target.value })}
                  />
                </Field>
                <Button type="submit" variant="secondary">
                  Buscar
                </Button>
              </form>
            ) : null}
            {empty ? (
              <p className="text-body-sm text-ink-muted">
                {mode === 'SUGGESTED'
                  ? 'A busca não encontrou um lançamento compatível, mas você pode conferir outras datas.'
                  : 'Nenhum lançamento foi encontrado neste período, então tente outras datas.'}
              </p>
            ) : null}
            {items.length > 0 ? (
              <fieldset className="space-y-2">
                <legend className="sr-only">Lançamentos do extrato</legend>
                {items.map((candidate) => (
                  <CandidateOption
                    key={candidate.transaction.id}
                    candidate={candidate}
                    all={items}
                    checked={selected === candidate.transaction.id}
                    onSelect={() => setSelected(candidate.transaction.id)}
                    onIgnore={
                      mode === 'SUGGESTED'
                        ? () => ignore.mutate(candidate.transaction.id)
                        : undefined
                    }
                  />
                ))}
              </fieldset>
            ) : null}
            {candidates.hasNextPage ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => void candidates.fetchNextPage()}
              >
                Carregar mais
              </Button>
            ) : null}
            {mode === 'SUGGESTED' ? (
              <Button
                type="button"
                variant="link"
                onClick={() => {
                  setMode('MANUAL')
                  setSelected(null)
                }}
              >
                Buscar em outras datas
              </Button>
            ) : null}
          </>
        )}
      </div>
    </Dialog>
  )
}

function CandidateOption({
  candidate,
  all,
  checked,
  onSelect,
  onIgnore,
}: {
  readonly candidate: RecurringCandidate
  readonly all: readonly RecurringCandidate[]
  readonly checked: boolean
  readonly onSelect: () => void
  readonly onIgnore?: () => void
}) {
  const { formatMoney } = useValueVisibility()
  const { transaction } = candidate
  const description = transaction.description ?? NO_DESCRIPTION
  const date = formatDate(transaction.postedOn)
  // Motivos aparecem apenas quando distinguem as opções.
  const distinct = candidate.divergences.filter(
    (reason) => !all.every((other) => other.divergences.includes(reason)),
  )
  return (
    <div className="rounded-card border border-line p-3">
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="radio"
          name="recurring-candidate"
          className="mt-1 size-5"
          checked={checked}
          onChange={onSelect}
        />
        <span className="min-w-0 text-body-sm">
          <span className="block font-semibold text-ink">{description}</span>
          <span className="block text-ink-muted">
            {date}
            {transaction.account ? ` · ${transaction.account.name}` : ''} ·{' '}
            {formatMoney(transaction.effectiveAmount.replace(/^-/, ''), transaction.currency)}
          </span>
          {distinct.length > 0 ? (
            <span className="block text-ink-muted">
              {distinct.map((reason) => DIVERGENCES[reason]).join(' · ')}
            </span>
          ) : null}
        </span>
      </label>
      {onIgnore ? (
        <Button
          type="button"
          variant="link"
          onClick={onIgnore}
          aria-label={`Ignorar sugestão: ${description}, ${date}`}
        >
          Ignorar sugestão
        </Button>
      ) : null}
    </div>
  )
}
