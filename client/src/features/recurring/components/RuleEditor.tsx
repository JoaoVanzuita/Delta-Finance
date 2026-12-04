import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'

import { recurringApi, type Account, type Category, type RecurringRule } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { formatDate } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

import { accountName, errorMessage, FREQUENCIES, nextShortDate, parseAmount } from '../labels'
import { useIntentKey } from '../useIntentKey'

export interface RuleEditorProps {
  readonly rule?: RecurringRule | null
  readonly accounts: readonly Account[]
  readonly categories: readonly Category[]
  readonly onClose: () => void
  readonly onSaved: () => void
}

export function RuleEditor({ rule, accounts, categories, onClose, onSaved }: RuleEditorProps) {
  const queryClient = useQueryClient()
  const intentKey = useIntentKey()
  const [ruleId] = useState(() => rule?.id ?? crypto.randomUUID())
  const [name, setName] = useState(rule?.name ?? '')
  const [accountId, setAccountId] = useState(rule?.account ? rule.accountId : '')
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? '')
  const [direction, setDirection] = useState<RecurringRule['direction']>(
    rule?.direction ?? 'EXPENSE',
  )
  const [first, setFirst] = useState(rule?.firstExpectedOn ?? '')
  const [frequency, setFrequency] = useState<RecurringRule['frequency']>(
    rule?.frequency ?? 'MONTHLY',
  )
  const [amountMode, setAmountMode] = useState<RecurringRule['amountMode']>(
    rule?.amountMode ?? 'FIXED',
  )
  const [amount, setAmount] = useState(rule?.amount?.replace('.', ',') ?? '')
  const [amountError, setAmountError] = useState<string | null>(null)
  const shortDate = nextShortDate(first, frequency)

  const save = useMutation({
    mutationFn: (parsed: string | null) => {
      const account = accounts.find((item) => item.id === accountId)
      const terms = {
        name: name.trim(),
        direction,
        accountId,
        currency: account?.currency ?? rule?.currency ?? 'BRL',
        categoryId: categoryId || null,
        frequency,
        firstExpectedOn: first,
        amountMode,
        amount: parsed,
      }
      return rule
        ? recurringApi.updateRule(rule.id, { ...terms, expectedVersion: rule.version })
        : recurringApi.createRule(
            { ruleId, ...terms },
            intentKey(JSON.stringify({ ruleId, ...terms })),
          )
    },
    onSuccess: onSaved,
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.recurring }),
  })
  const fieldError = (field: string) =>
    save.error instanceof ApiError ? save.error.fieldMessage(field) : undefined

  function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseAmount(amount)
    const optionalEmpty = amountMode === 'VARIABLE' && !amount.trim()
    if (!parsed && !optionalEmpty) {
      setAmountError('Informe um valor maior que zero.')
      return
    }
    setAmountError(null)
    save.mutate(parsed)
  }

  const amountMessage = amountError ?? fieldError('amount')

  return (
    <Dialog
      open
      onClose={onClose}
      busy={save.isPending}
      title={rule ? 'Editar regra' : 'Criar regra'}
      description={rule ? 'A mudança vale para previsões abertas a partir de hoje.' : undefined}
    >
      <form onSubmit={submit} className="space-y-4">
        {save.error && !(save.error instanceof ApiError && save.error.fieldErrors.length > 0) ? (
          <Alert variant="danger">{errorMessage(save.error)}</Alert>
        ) : null}
        <Field id="rule-name" label="Nome" error={fieldError('name')}>
          <Input
            id="rule-name"
            required
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field id="rule-account" label="Conta bancária" error={fieldError('accountId')}>
          <Select
            id="rule-account"
            required
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
          >
            <option value="">Selecione</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {accountName(account)} ({account.currency})
              </option>
            ))}
          </Select>
        </Field>
        <Field id="rule-category" label="Categoria" error={fieldError('categoryId')}>
          <Select
            id="rule-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Sem categoria</option>
            {categories
              .filter((category) => category.active || category.id === rule?.categoryId)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </Select>
        </Field>
        <Choice
          legend="Sentido"
          name="rule-direction"
          value={direction}
          options={[
            ['INCOME', 'Entrada'],
            ['EXPENSE', 'Saída'],
          ]}
          onChange={setDirection}
        />
        <Field id="rule-first" label="Primeira data prevista" error={fieldError('firstExpectedOn')}>
          <Input
            id="rule-first"
            type="date"
            required
            value={first}
            onChange={(event) => setFirst(event.target.value)}
          />
        </Field>
        {shortDate ? (
          <p className="text-body-sm text-ink-muted">Próxima data curta: {formatDate(shortDate)}</p>
        ) : null}
        <Field id="rule-frequency" label="Frequência">
          <Select
            id="rule-frequency"
            value={frequency}
            onChange={(event) => setFrequency(event.target.value as RecurringRule['frequency'])}
          >
            {Object.entries(FREQUENCIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Choice
          legend="Valor"
          name="rule-amount-mode"
          value={amountMode}
          options={[
            ['FIXED', 'Valor fixo'],
            ['VARIABLE', 'Valor variável'],
          ]}
          onChange={setAmountMode}
        />
        <Field
          id="rule-amount"
          label={amountMode === 'FIXED' ? 'Valor previsto' : 'Estimativa (opcional)'}
          error={amountMessage}
        >
          <Input
            id="rule-amount"
            inputMode="decimal"
            value={amount}
            aria-invalid={amountMessage ? true : undefined}
            aria-describedby={amountMessage ? 'rule-amount-error' : undefined}
            onChange={(event) => setAmount(event.target.value)}
          />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {rule ? 'Salvar' : 'Criar'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function Choice<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  readonly legend: string
  readonly name: string
  readonly value: T
  readonly options: ReadonlyArray<readonly [T, string]>
  readonly onChange: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className="text-body-sm font-medium text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-4">
        {options.map(([option, label]) => (
          <label key={option} className="flex min-h-11 items-center gap-2 text-body-sm text-ink">
            <input
              type="radio"
              name={name}
              className="size-5"
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
