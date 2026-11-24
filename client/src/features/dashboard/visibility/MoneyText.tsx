import type { MoneyFormatOptions } from '@/lib/format'

import { HIDDEN_VALUE_LABEL, useValueVisibility } from './ValueVisibilityContext'

interface MoneyTextProps {
  readonly value: string | null | undefined
  readonly currency?: string
  readonly className?: string
  readonly fallback?: string
  readonly signDisplay?: MoneyFormatOptions['signDisplay']
  /** Rótulo adicional para leitores de tela quando o valor está visível. */
  readonly label?: string
}

/**
 * Montante do Dashboard consistente com a ocultação de valores.
 *
 * Quando oculto, o texto visível e o nome acessível não contêm o valor real.
 */
export function MoneyText({
  value,
  currency = 'BRL',
  className,
  fallback,
  signDisplay,
  label,
}: MoneyTextProps) {
  const { hidden, formatMoney } = useValueVisibility()
  const text = formatMoney(value, currency, { fallback, signDisplay })
  return (
    <span
      className={className}
      aria-label={hidden ? HIDDEN_VALUE_LABEL : label}
      data-hidden-money={hidden ? 'true' : undefined}
    >
      {text}
    </span>
  )
}
