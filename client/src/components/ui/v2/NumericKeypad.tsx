import type { KeyboardEvent } from 'react'
import { Delete } from 'lucide-react'

import { cn } from '@/lib/cn'

export interface NumericKeypadProps {
  /** Só dígitos, em centavos (`"4290"` = 42,90). */
  readonly value: string
  readonly onChange: (digits: string) => void
  readonly maxDigits?: number
  readonly className?: string
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'backspace'] as const

/** Teclado numérico do "+": 12 teclas de 54 px, valor em centavos, `00` e apagar. */
export function NumericKeypad({ value, onChange, maxDigits = 9, className }: NumericKeypadProps) {
  function push(key: string) {
    const next = (value + key).replace(/^0+/, '')
    onChange(next.slice(0, maxDigits))
  }

  function onKeyDown(event: KeyboardEvent) {
    if (/^\d$/.test(event.key)) {
      event.preventDefault()
      push(event.key)
    } else if (event.key === 'Backspace') {
      event.preventDefault()
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div
      role="group"
      aria-label="Teclado numérico"
      onKeyDown={onKeyDown}
      className={cn('grid grid-cols-3 gap-1.5 px-4', className)}
    >
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          aria-label={key === 'backspace' ? 'Apagar' : key}
          onClick={() => (key === 'backspace' ? onChange(value.slice(0, -1)) : push(key))}
          className="numeric flex h-[54px] items-center justify-center rounded-[12px] bg-canvas text-[1.375rem] font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus active:bg-track"
        >
          {key === 'backspace' ? <Delete aria-hidden="true" className="size-6" /> : key}
        </button>
      ))}
    </div>
  )
}
