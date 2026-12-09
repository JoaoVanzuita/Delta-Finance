import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { formatCivilMonth, shiftCivilMonth } from '@/lib/format'
import { FIRST_MONTH, LAST_MONTH } from '@/lib/month/useMonthParam'

import { MonthPickerDialog } from './month-picker-dialog'

export function MonthStepper({
  month,
  onChange,
}: {
  readonly month: string
  readonly onChange: (month: string) => void
}) {
  const [open, setOpen] = useState(false)
  const label = formatCivilMonth(month)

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
        onClick={() => setOpen(true)}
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
      {open ? (
        <MonthPickerDialog open month={month} onClose={() => setOpen(false)} onConfirm={onChange} />
      ) : null}
    </div>
  )
}
