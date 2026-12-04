import {
  investmentsApi,
  type InvestmentHolding,
  type InvestmentIncomeInput,
  type InvestmentIncomeItem,
} from '@/lib/api/finance'
import { useEffect, useId, useState, type FormEvent } from 'react'

import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { ApiError } from '@/lib/api/problem'
import { formatMoney, normalizeMoneyInput, todayIsoDate } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

import { formatDayMonth, incomeTransactionHref } from '../format'

const INCOME_TYPES = [
  { value: 'DIVIDEND', label: 'Dividendo' },
  { value: 'INTEREST', label: 'Juro/rendimento' },
  { value: 'JCP', label: 'JCP' },
  { value: 'RENT', label: 'Aluguel de FII' },
  { value: 'COUPON', label: 'Cupom' },
  { value: 'OTHER', label: 'Outro' },
] as const

function messageFrom(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

function today(): string {
  return todayIsoDate()
}

const DAY_MS = 86_400_000
const WINDOW_DAYS = 5

function shiftDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Crédito da conta já reconhecido pelo servidor para a posição, perto da data informada. */
function useAccountCredit(investmentId: string, date: string): InvestmentIncomeItem | undefined {
  const [settledDate, setSettledDate] = useState(date)
  useEffect(() => {
    const timer = setTimeout(() => setSettledDate(date), 300)
    return () => clearTimeout(timer)
  }, [date])

  const valid = /^[1-9]\d{3}-\d{2}-\d{2}$/.test(settledDate)
  const from = valid ? shiftDays(settledDate, -WINDOW_DAYS) : ''
  const to = valid ? shiftDays(settledDate, WINDOW_DAYS) : ''
  const query = useQuery({
    // Chave própria: a consulta da janela não substitui a lista da aba.
    queryKey: queryKeys.investmentIncomeWindow(from, to),
    queryFn: () => investmentsApi.investmentIncome(from, to),
    enabled: valid && Boolean(investmentId),
  })

  if (!investmentId || settledDate !== date) return undefined
  const distance = (item: InvestmentIncomeItem) =>
    Math.abs(Date.parse(item.date) - Date.parse(date))
  return query.data?.items
    .filter((item) => item.source === 'BANK' && item.investmentId === investmentId)
    .sort((left, right) => distance(left) - distance(right))[0]
}

interface InvestmentIncomeFormProps {
  readonly holdings: readonly InvestmentHolding[]
  readonly initial?: InvestmentIncomeItem
  readonly onSaved: () => void
  readonly onCancel?: () => void
  readonly embedded?: boolean
}

/** Formulário de provento manual vinculado a uma posição importada. */
export function InvestmentIncomeForm({
  holdings,
  initial,
  onSaved,
  onCancel,
  embedded = false,
}: InvestmentIncomeFormProps) {
  const baseId = useId()
  const [targetKey, setTargetKey] = useState(initial?.investmentId ?? '')
  const [incomeType, setIncomeType] = useState<string>(initial?.incomeType ?? 'DIVIDEND')
  const [incomeDate, setIncomeDate] = useState(initial?.date ?? today())
  const [amount, setAmount] = useState(initial?.amount ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [error, setError] = useState<string | null>(null)
  const credit = useAccountCredit(targetKey, incomeDate)

  const targets = holdings.map((holding) => ({
    key: holding.id,
    label: `${holding.name ?? 'Posição importada'}${holding.code ? ` (${holding.code})` : ''}`,
  }))

  const save = useMutation({
    mutationFn: (input: InvestmentIncomeInput) =>
      initial
        ? investmentsApi.updateInvestmentIncome(initial.id ?? '', input)
        : investmentsApi.createInvestmentIncome(input),
    onSuccess: () => {
      setError(null)
      if (!initial) {
        setTargetKey('')
        setAmount('')
        setDescription('')
        setIncomeDate(today())
      }
      onSaved()
    },
    onError: (caught) => {
      setError(messageFrom(caught, 'Não foi possível salvar o provento.'))
    },
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!targetKey) {
      setError('Selecione a posição do provento.')
      return
    }
    save.mutate({
      providerInvestmentId: targetKey,
      incomeType: incomeType as InvestmentIncomeInput['incomeType'],
      incomeDate,
      amount: normalizeMoneyInput(amount),
      description: description.trim() || undefined,
    })
  }

  if (targets.length === 0) {
    return (
      <p className="rounded-card border border-line bg-surface-muted p-3 text-sm text-ink-muted">
        Nenhuma posição importada disponível para receber provento. Atualize a instituição primeiro.
      </p>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={
        embedded ? 'space-y-3' : 'space-y-3 rounded-card border border-line bg-surface p-4'
      }
      aria-labelledby={embedded ? undefined : `${baseId}-title`}
    >
      {!embedded ? (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 id={`${baseId}-title`} className="text-sm font-semibold text-ink">
            {initial ? 'Editar provento manual' : 'Registrar provento manual'}
          </h3>
          {initial && onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-11 items-center rounded-card border border-line bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              Cancelar edição
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted sm:col-span-2">
          Posição
          <select
            value={targetKey}
            onChange={(event) => setTargetKey(event.target.value)}
            className="min-h-11 rounded-card border border-line bg-surface px-3 text-sm text-ink"
            required
          >
            <option value="">Selecione</option>
            {targets.map((target) => (
              <option key={target.key} value={target.key}>
                {target.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
          Tipo
          <select
            value={incomeType}
            onChange={(event) => setIncomeType(event.target.value)}
            className="min-h-11 rounded-card border border-line bg-surface px-3 text-sm text-ink"
          >
            {INCOME_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
          Data
          <input
            type="date"
            value={incomeDate}
            max={today()}
            onChange={(event) => setIncomeDate(event.target.value)}
            className="min-h-11 rounded-card border border-line bg-surface px-3 text-sm text-ink"
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
          Valor (BRL)
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            placeholder="Ex.: 12.50"
            className="min-h-11 rounded-card border border-line bg-surface px-3 text-sm text-ink"
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
          Descrição (opcional)
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            className="min-h-11 rounded-card border border-line bg-surface px-3 text-sm text-ink"
          />
        </label>
      </div>

      <div
        role="status"
        className={
          credit?.transactionId
            ? 'rounded-card border border-warning/40 bg-warning-soft p-3 text-sm text-ink'
            : 'sr-only'
        }
      >
        {credit?.transactionId ? (
          <>
            <p>
              {`Já há crédito de ${formatMoney(credit.amount, 'BRL')} em ${formatDayMonth(credit.date)} na conta de investimento para esta posição. Se for o mesmo provento, não é preciso registrá-lo.`}
            </p>
            <Link
              to={incomeTransactionHref(credit.transactionId)}
              className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
            >
              Abrir lançamento
            </Link>
          </>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={save.isPending}
          className="inline-flex min-h-11 items-center justify-center rounded-card bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
        >
          {initial ? 'Salvar provento' : 'Registrar provento'}
        </button>
        {embedded && onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            Cancelar
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-expense">
          {error}
        </p>
      ) : null}
    </form>
  )
}
