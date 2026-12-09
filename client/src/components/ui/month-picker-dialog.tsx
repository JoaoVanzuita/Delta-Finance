import { useId, useRef, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { isCivilMonth } from '@/lib/month/useMonthParam'

const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

export interface MonthPickerDialogProps {
  readonly open: boolean
  readonly month: string
  readonly onClose: () => void
  /** Chamado só com um mês diferente do atual e válido (AAAA-MM). */
  readonly onConfirm: (month: string) => void
}

/** Seletor de mês e ano em diálogo, compartilhado por `MonthStepper` e `MonthHeader`. */
export function MonthPickerDialog({ open, month, onClose, onConfirm }: MonthPickerDialogProps) {
  const id = useId()
  const monthField = useRef<HTMLSelectElement>(null)
  const [year, setYear] = useState(() => month.slice(0, 4))
  const [number, setNumber] = useState(() => month.slice(5))
  const draft = `${year.padStart(4, '0')}-${number}`
  const valid = /^\d{1,4}$/.test(year) && isCivilMonth(draft)

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid) return
    onClose()
    if (draft !== month) onConfirm(draft)
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Escolher mês"
      size="sm"
      initialFocusRef={monthField}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form={id} disabled={!valid}>
            Confirmar
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={confirm} className="grid grid-cols-2 gap-3">
        <Field id={`${id}-month`} label="Mês">
          <Select
            className="min-h-11"
            ref={monthField}
            id={`${id}-month`}
            value={number}
            onChange={(event) => setNumber(event.target.value)}
          >
            {MONTHS.map((name, index) => (
              <option key={name} value={String(index + 1).padStart(2, '0')}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={`${id}-year`} label="Ano">
          <Input
            className="min-h-11"
            id={`${id}-year`}
            inputMode="numeric"
            maxLength={4}
            value={year}
            onChange={(event) => setYear(event.target.value)}
          />
        </Field>
      </form>
    </Dialog>
  )
}
