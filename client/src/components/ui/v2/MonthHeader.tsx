import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { MonthPickerDialog } from '@/components/ui/month-picker-dialog'
import { cn } from '@/lib/cn'
import { currentCivilMonth, formatCivilMonth, shiftCivilMonth } from '@/lib/format'
import { FIRST_MONTH, LAST_MONTH } from '@/lib/month/useMonthParam'

export interface MonthHeaderProps {
  /** Mês civil `AAAA-MM`. */
  readonly month: string
  readonly onChange: (month: string) => void
  /** Elemento do título; use `h1` quando o mês é o título da tela. */
  readonly as?: 'h1' | 'h2' | 'h3'
  /** À direita: `SyncPill`, avatar, busca. */
  readonly trailing?: ReactNode
  readonly className?: string
}

const SWIPE_PX = 56

function titleFor(month: string): string {
  const long = formatCivilMonth(month)
  const [name = long, year] = long.split(' de ')
  const capitalized = name.charAt(0).toUpperCase() + name.slice(1)
  const sameYear = month.slice(0, 4) === currentCivilMonth().slice(0, 4)
  return sameYear || !year ? capitalized : `${capitalized} ${year}`
}

const navButton =
  'flex size-11 items-center justify-center rounded-pill text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-40'

/**
 * Cabeçalho de mês: ‹ Mês ›. Tocar no nome abre o seletor de mês e ano; no celular,
 * arrastar o cabeçalho para os lados troca o mês.
 */
/**
 * As páginas refazem o cabeçalho ao trocar de mês (carregando → carregado), o que
 * desmonta o gatilho e perde o foco. Ao fechar o seletor marcamos o retorno; o
 * cabeçalho que montar em seguida (ou o atual) recebe o foco.
 */
let restoreFocusUntil = 0

export function MonthHeader({
  month,
  onChange,
  as: Title = 'h1',
  trailing,
  className,
}: MonthHeaderProps) {
  const [open, setOpen] = useState(false)
  const startX = useRef<number | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const label = formatCivilMonth(month)
  // O mês inicial já está no título; só mudanças são anunciadas.
  const [initialMonth] = useState(month)
  const [changed, setChanged] = useState(false)
  if (!changed && month !== initialMonth) setChanged(true)
  useEffect(() => {
    if (Date.now() < restoreFocusUntil && document.activeElement === document.body) {
      triggerRef.current?.focus({ preventScroll: true })
    }
  })
  const canPrev = month > FIRST_MONTH
  const canNext = month < LAST_MONTH

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType === 'touch' || event.pointerType === 'pen') startX.current = event.clientX
  }

  function onPointerUp(event: PointerEvent) {
    if (startX.current === null) return
    const delta = event.clientX - startX.current
    startX.current = null
    if (delta <= -SWIPE_PX && canNext) onChange(shiftCivilMonth(month, 1))
    if (delta >= SWIPE_PX && canPrev) onChange(shiftCivilMonth(month, -1))
  }

  return (
    <header
      className={cn('flex flex-wrap items-center justify-between pb-0.5 pl-2 pr-4 pt-2', className)}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        startX.current = null
      }}
    >
      <div role="group" aria-label="Mês de referência" className="flex items-center">
        <button
          type="button"
          aria-label="Mês anterior"
          disabled={!canPrev}
          onClick={() => onChange(shiftCivilMonth(month, -1))}
          className={navButton}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <Title className="m-0 min-w-[var(--min-w-month)] text-center text-title font-semibold">
          <button
            ref={triggerRef}
            type="button"
            aria-haspopup="dialog"
            aria-label={`Escolher mês, ${label}`}
            onClick={() => setOpen(true)}
            className="min-h-11 w-full rounded-control px-1 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {titleFor(month)}
          </button>
        </Title>
        <button
          type="button"
          aria-label="Próximo mês"
          disabled={!canNext}
          onClick={() => onChange(shiftCivilMonth(month, 1))}
          className={navButton}
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
        <span className="sr-only" role="status">
          {changed ? label : ''}
        </span>
      </div>
      {trailing ? <div className="ml-auto flex items-center gap-2">{trailing}</div> : null}
      {open ? (
        <MonthPickerDialog
          open
          month={month}
          onClose={() => {
            restoreFocusUntil = Date.now() + 1500
            setOpen(false)
          }}
          onConfirm={onChange}
        />
      ) : null}
    </header>
  )
}
