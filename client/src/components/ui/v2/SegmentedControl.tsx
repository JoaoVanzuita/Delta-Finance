import { useId, useRef, type KeyboardEvent } from 'react'

import { cn } from '@/lib/cn'

export interface SegmentOption<T extends string> {
  readonly value: T
  readonly label: string
}

export interface SegmentedControlProps<T extends string> {
  readonly options: readonly SegmentOption<T>[]
  readonly value: T
  readonly onChange: (value: T) => void
  /** Nome do grupo (`Tipo`, `Mês da fatura`). */
  readonly label: string
  /**
   * `radiogroup` (padrão): escolha de um valor. `tablist`: troca de painel; informe
   * `panelId` para ligar cada aba ao painel.
   */
  readonly role?: 'radiogroup' | 'tablist'
  readonly panelId?: string
  /** `fill` ocupa a largura toda (meses da fatura); `fit` ajusta ao conteúdo (tipo do "+"). */
  readonly width?: 'fit' | 'fill'
  readonly className?: string
}

/** Controle segmentado com seleção em fundo branco, setas do teclado e foco rotativo. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  role = 'radiogroup',
  panelId,
  width = 'fit',
  className,
}: SegmentedControlProps<T>) {
  const id = useId()
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const tabs = role === 'tablist'

  function onKeyDown(event: KeyboardEvent, index: number) {
    const last = options.length - 1
    const next =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null
    if (next === null) return
    event.preventDefault()
    const option = options[next]
    if (option) {
      onChange(option.value)
      refs.current[next]?.focus()
    }
  }

  return (
    <div
      role={role}
      aria-label={label}
      className={cn(
        'rounded-[12px] bg-track p-1',
        width === 'fill' ? 'grid' : 'inline-flex',
        className,
      )}
      style={
        width === 'fill'
          ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {options.map((option, index) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role={tabs ? 'tab' : 'radio'}
            id={tabs ? `${id}-${option.value}` : undefined}
            aria-selected={tabs ? selected : undefined}
            aria-checked={tabs ? undefined : selected}
            aria-controls={tabs ? panelId : undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'min-h-11 rounded-[8px] px-3 text-secondary transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
              selected
                ? 'bg-surface font-semibold text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
                : 'text-ink-muted hover:text-ink',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
