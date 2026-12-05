import { useId, useRef, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { formatCivilMonth, shiftCivilMonth } from '@/lib/format'
import { FIRST_MONTH, isCivilMonth, LAST_MONTH } from '@/lib/month/useMonthParam'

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

export function MonthStepper({
  month,
  onChange,
}: {
  readonly month: string
  readonly onChange: (month: string) => void
}) {
  const id = useId()
  const monthField = useRef<HTMLSelectElement>(null)
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState('')
  const [number, setNumber] = useState('')
  const draft = `${year.padStart(4, '0')}-${number}`
  const valid = /^\d{1,4}$/.test(year) && isCivilMonth(draft)
  const label = formatCivilMonth(month)

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid) return
    setOpen(false)
    if (draft !== month) onChange(draft)
  }

  return (
    <div
      role="group"
      aria-label="Mês de referência"
      className="inline-flex max-w-full items-center gap-1"
    >
      <IconButton
        label="Mês anterior"
        disabled={month === FIRST_MONTH}
        onClick={() => onChange(shiftCivilMonth(month, -1))}
      >
        <ChevronLeft className="size-5" />
      </IconButton>
      <Button
        type="button"
        variant="secondary"
        aria-haspopup="dialog"
        aria-label={`Escolher mês, ${label}`}
        className="min-h-11 min-w-0 whitespace-normal"
        onClick={() => {
          setYear(month.slice(0, 4))
          setNumber(month.slice(5))
          setOpen(true)
        }}
      >
        {label}
      </Button>
      <IconButton
        label="Próximo mês"
        disabled={month === LAST_MONTH}
        onClick={() => onChange(shiftCivilMonth(month, 1))}
      >
        <ChevronRight className="size-5" />
      </IconButton>
      <span className="sr-only" role="status">
        {label}
      </span>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Escolher mês"
        size="sm"
        initialFocusRef={monthField}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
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
    </div>
  )
}
