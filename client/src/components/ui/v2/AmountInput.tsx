import type { Ref } from 'react'

import { cn } from '@/lib/cn'

import { digitsToDecimal } from './keypad-digits'
import type { MoneyTone } from './Money'

export interface AmountInputProps {
  /** Centavos em dígitos, como no `NumericKeypad` (`"4290"` = 42,90). */
  readonly digits: string
  readonly onChange: (digits: string) => void
  readonly tone: MoneyTone
  readonly label: string
  /** Para o foco inicial de uma Sheet; sem `autoFocus`, que roubaria o retorno de foco. */
  readonly inputRef?: Ref<HTMLInputElement>
}

const TONES: Record<MoneyTone, string> = {
  ink: 'text-ink',
  income: 'text-income',
  danger: 'text-danger',
  muted: 'text-ink-muted',
}

const MAX_DIGITS = 12

/** Valor digitado no desktop: guarda os mesmos dígitos do teclado e formata como `42,90`. */
export function AmountInput({ digits, onChange, tone, label, inputRef }: AmountInputProps) {
  const display = digits ? digitsToDecimal(digits).replace('.', ',') : ''

  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      ref={inputRef}
      aria-label={label}
      placeholder="0,00"
      value={display}
      onChange={(event) => {
        const next = event.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS)
        onChange(next)
      }}
      className={cn(
        'min-h-11 w-full bg-transparent text-center text-hero font-semibold tabular-nums',
        'placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
        TONES[tone],
      )}
    />
  )
}
