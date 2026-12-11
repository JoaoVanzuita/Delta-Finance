import { useId, type ReactNode } from 'react'

import { cn } from '@/lib/cn'

export interface SwitchProps {
  readonly checked: boolean
  readonly onCheckedChange: (checked: boolean) => void
  /** Rótulo visível (`Conta nos gastos`); também é o nome acessível da chave. */
  readonly label: ReactNode
  readonly description?: ReactNode
  readonly disabled?: boolean
  readonly className?: string
}

/** Chave liga/desliga (`role="switch"`) de 44×26 px com rótulo à esquerda. */
export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  className,
}: SwitchProps) {
  const labelId = useId()
  const descriptionId = useId()
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-4', className)}>
      <div className="min-w-0">
        <span id={labelId} className="text-copy text-ink">
          {label}
        </span>
        {description ? (
          <p id={descriptionId} className="text-secondary text-ink-muted">
            {description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative h-[var(--h-switch)] w-11 shrink-0 rounded-pill transition-colors duration-[var(--motion-base)]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
          'disabled:cursor-not-allowed disabled:opacity-50',
          checked ? 'bg-ink' : 'bg-line-strong',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'absolute top-[3px] size-5 rounded-pill bg-surface transition-[left] duration-[var(--motion-base)]',
            checked ? 'left-[21px]' : 'left-[3px]',
          )}
        />
      </button>
    </div>
  )
}
