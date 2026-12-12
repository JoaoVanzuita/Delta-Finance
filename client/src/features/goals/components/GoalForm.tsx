import { accountsApi, investmentsApi, type Goal, type GoalInput } from '@/lib/api/finance'
import { useId, useState, type FormEvent } from 'react'

import { useQuery } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { normalizeMoneyInput, parseMoneyInput } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

type SourceType = NonNullable<GoalInput['sourceType']>

interface GoalFormProps {
  readonly initial?: Goal
  readonly pending: boolean
  readonly submitLabel: string
  readonly onSubmit: (input: GoalInput) => void
  readonly onCancel?: () => void
}

function normalizeDecimal(value: string): string {
  return normalizeMoneyInput(value)
}

function isPositive(value: string): boolean {
  if (!value.trim()) return false
  const number = parseMoneyInput(value)
  return Number.isFinite(number) && number > 0
}

function isNonNegative(value: string): boolean {
  if (!value.trim()) return false
  const number = parseMoneyInput(value)
  return Number.isFinite(number) && number >= 0
}

function sourceValue(goal: Goal | undefined): string {
  if (!goal?.sourceType) return 'MANUAL'
  if (goal.sourceType === 'MANUAL') return 'MANUAL'
  return `${goal.sourceType}:${goal.sourceId ?? ''}`
}

/** Formulário de meta com quatro campos lógicos; não oferece qualquer ação financeira. */
export function GoalForm({ initial, pending, submitLabel, onSubmit, onCancel }: GoalFormProps) {
  const baseId = useId()
  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const investmentsQuery = useQuery({
    queryKey: queryKeys.goalInvestmentSources,
    queryFn: () => investmentsApi.investmentHoldings('ACTIVE'),
  })
  const [name, setName] = useState(initial?.name ?? '')
  const [targetAmount, setTargetAmount] = useState(initial?.targetAmount ?? '')
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? '')
  const [source, setSource] = useState(() => sourceValue(initial))
  const [manualAmount, setManualAmount] = useState(initial?.manualAmount ?? '')
  const [error, setError] = useState<string | null>(null)

  const eligibleAccounts = (accountsQuery.data?.items ?? []).filter(
    (account) =>
      account.currency === 'BRL' &&
      account.status === 'ACTIVE' &&
      (account.type === 'BANK' || account.type === 'CASH' || account.type === 'WALLET'),
  )
  const eligibleHoldings = (investmentsQuery.data?.items ?? []).filter(
    (holding) => (holding.currency ?? 'BRL') === 'BRL' && holding.status !== 'CLOSED',
  )
  const sourceType: SourceType = source.startsWith('ACCOUNT:')
    ? 'ACCOUNT'
    : source.startsWith('INVESTMENT:')
      ? 'INVESTMENT'
      : 'MANUAL'
  const knownSourceMissing =
    initial &&
    initial.sourceType !== 'MANUAL' &&
    sourceType !== 'MANUAL' &&
    !eligibleAccounts.some((account) => `ACCOUNT:${account.id}` === source) &&
    !eligibleHoldings.some((holding) => `INVESTMENT:${holding.id}` === source)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!name.trim()) {
      setError('Informe o nome da meta.')
      return
    }
    const target = normalizeDecimal(targetAmount)
    if (!isPositive(target)) {
      setError('Informe um valor-alvo maior que zero.')
      return
    }

    if (sourceType === 'MANUAL') {
      const amount = normalizeDecimal(manualAmount)
      if (!isNonNegative(amount)) {
        setError('Informe a quantia manual, inclusive zero.')
        return
      }
      onSubmit({
        name: name.trim(),
        targetAmount: target,
        targetDate: targetDate || null,
        sourceType: 'MANUAL',
        manualAmount: amount,
      })
      return
    }

    const sourceId = source.split(':')[1] ?? ''
    if (!sourceId) {
      setError('Selecione a conta ou a posição de investimento.')
      return
    }
    onSubmit({
      name: name.trim(),
      targetAmount: target,
      targetDate: targetDate || null,
      sourceType,
      sourceId,
    })
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      <p className="overline text-ink-muted">Informações da meta</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-copy" htmlFor={`${baseId}-name`}>
          <span className="font-medium text-ink">Nome da meta</span>
          <Input
            id={`${baseId}-name`}
            type="text"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            className="mt-1"
          />
        </label>

        <label className="block text-copy" htmlFor={`${baseId}-target`}>
          <span className="font-medium text-ink">Valor-alvo</span>
          <Input
            id={`${baseId}-target`}
            type="text"
            inputMode="decimal"
            value={targetAmount}
            onChange={(event) => setTargetAmount(event.target.value)}
            className="mt-1"
          />
        </label>

        <label className="block text-copy" htmlFor={`${baseId}-date`}>
          <span className="font-medium text-ink">Data-alvo</span>
          <Input
            id={`${baseId}-date`}
            type="date"
            value={targetDate}
            onChange={(event) => setTargetDate(event.target.value)}
            className="mt-1"
          />
        </label>

        <label className="block text-copy" htmlFor={`${baseId}-source`}>
          <span className="font-medium text-ink">Fonte</span>
          <Select
            id={`${baseId}-source`}
            value={source}
            onChange={(event) => setSource(event.target.value)}
            className="mt-1"
          >
            <option value="MANUAL">Valor manual</option>
            {knownSourceMissing ? (
              <option value={source}>{initial?.sourceLabel ?? 'Fonte'} (indisponível)</option>
            ) : null}
            {eligibleAccounts.length > 0 ? (
              <optgroup label="Contas">
                {eligibleAccounts.map((account) => (
                  <option key={account.id} value={`ACCOUNT:${account.id}`}>
                    {account.alias ?? account.institutionName ?? 'Conta'}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {eligibleHoldings.length > 0 ? (
              <optgroup label="Investimentos">
                {eligibleHoldings.map((holding) => (
                  <option key={holding.id} value={`INVESTMENT:${holding.id}`}>
                    {holding.code ? `${holding.code} · ${holding.name ?? 'Posição'}` : holding.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </Select>
        </label>
      </div>

      {sourceType === 'MANUAL' ? (
        <label className="block text-copy" htmlFor={`${baseId}-manual`}>
          <span className="font-medium text-ink">Quantia manual</span>
          <Input
            id={`${baseId}-manual`}
            type="text"
            inputMode="decimal"
            value={manualAmount}
            onChange={(event) => setManualAmount(event.target.value)}
            className="mt-1"
          />
          <span className="mt-1 block text-secondary text-ink-muted">
            Informe quanto já foi guardado. Zero é um valor válido.
          </span>
        </label>
      ) : null}

      <p className="rounded-card border border-line bg-surface-muted p-3 text-secondary text-ink-muted">
        O progresso acompanha a totalidade do saldo da fonte escolhida ou a quantia manual. Nenhum
        lançamento é criado e nenhum dinheiro é movimentado.
      </p>

      {error ? (
        <p role="alert" className="text-copy text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending} loadingLabel="Salvando…">
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        ) : null}
      </div>
    </form>
  )
}
