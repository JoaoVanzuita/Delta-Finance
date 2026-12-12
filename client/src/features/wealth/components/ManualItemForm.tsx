import { useId, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { normalizeMoneyInput, parseMoneyInput } from '@/lib/format'

import type { WealthManualItem, WealthManualItemInput } from '@/lib/api/finance'

type Kind = WealthManualItem['kind']

interface ManualItemFormProps {
  readonly initial?: WealthManualItem
  readonly pending: boolean
  readonly submitLabel: string
  readonly onSubmit: (input: WealthManualItemInput) => void
  readonly onCancel?: () => void
}

function normalizeDecimal(value: string): string {
  return normalizeMoneyInput(value)
}

function isNonNegative(value: string): boolean {
  if (!value.trim()) return false
  const number = parseMoneyInput(value)
  return Number.isFinite(number) && number >= 0
}

/** Formulário de ativo/passivo manual; o valor é sempre magnitude positiva. */
export function ManualItemForm({
  initial,
  pending,
  submitLabel,
  onSubmit,
  onCancel,
}: ManualItemFormProps) {
  const baseId = useId()
  const [kind, setKind] = useState<Kind>(initial?.kind ?? 'ASSET')
  const [type, setType] = useState(initial?.type ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [referenceValue, setReferenceValue] = useState(initial?.referenceValue ?? '')
  const [referenceDate, setReferenceDate] = useState(initial?.referenceDate ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!type.trim()) {
      setError('Informe o tipo do item.')
      return
    }
    if (!description.trim()) {
      setError('Informe a descrição.')
      return
    }
    const value = normalizeDecimal(referenceValue)
    if (!isNonNegative(value)) {
      setError('Informe o valor de referência.')
      return
    }
    if (!referenceDate) {
      setError('Informe a data de referência.')
      return
    }

    onSubmit({
      kind,
      type: type.trim(),
      description: description.trim(),
      referenceValue: value,
      referenceDate,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    })
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`${baseId}-kind`} label="Natureza">
          <Select
            id={`${baseId}-kind`}
            value={kind}
            onChange={(event) => setKind(event.target.value as Kind)}
          >
            <option value="ASSET">Ativo</option>
            <option value="LIABILITY">Passivo</option>
          </Select>
        </Field>

        <Field id={`${baseId}-type`} label="Tipo do item">
          <Input
            id={`${baseId}-type`}
            type="text"
            value={type}
            onChange={(event) => setType(event.target.value)}
            maxLength={60}
            placeholder="Ex.: IMOVEL, VEICULO, EMPRESTIMO"
          />
        </Field>

        <Field id={`${baseId}-description`} label="Descrição">
          <Input
            id={`${baseId}-description`}
            type="text"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={200}
          />
        </Field>

        <Field id={`${baseId}-value`} label="Valor de referência">
          <Input
            id={`${baseId}-value`}
            type="text"
            inputMode="decimal"
            value={referenceValue}
            onChange={(event) => setReferenceValue(event.target.value)}
          />
        </Field>

        <Field id={`${baseId}-date`} label="Data de referência">
          <Input
            id={`${baseId}-date`}
            type="date"
            value={referenceDate}
            onChange={(event) => setReferenceDate(event.target.value)}
          />
        </Field>
      </div>

      <Field id={`${baseId}-notes`} label="Observações">
        <Textarea
          id={`${baseId}-notes`}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={2000}
          rows={2}
        />
      </Field>

      {error ? (
        <p role="alert" className="text-copy text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending} loading={pending} loadingLabel="Salvando…">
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
