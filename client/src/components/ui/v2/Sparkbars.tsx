import { cn } from '@/lib/cn'
import { HIDDEN_VALUE_LABEL, useValueVisibility } from '@/features/dashboard/visibility'
import { splitMoney } from './money-parts'

export interface SparkbarItem {
  readonly key: string
  /** Rótulo curto sob a barra (`jul`). */
  readonly shortLabel: string
  /** Nome completo para o leitor de tela (`Dezembro`). */
  readonly name: string
  /** Valor com sinal, decimal em texto. Negativo = barra de alerta. */
  readonly value: string
}

export interface SparkbarsProps {
  readonly items: readonly SparkbarItem[]
  /** Nome do grupo (`Últimos seis meses`). */
  readonly label: string
  readonly selectedKey?: string
  /** Sem `onSelect` as barras são apenas informativas. */
  readonly onSelect?: (key: string) => void
  /** Frase lida por barra; padrão `Nome: valor`. */
  readonly describe?: (item: SparkbarItem, formattedValue: string) => string
  readonly currency?: string
  /** Mostra `{mês} · {valor}` do item selecionado acima das barras (valor mascarado se oculto). */
  readonly showSelectedValue?: boolean
  readonly className?: string
}

const MAX_HEIGHT = 64
const MIN_HEIGHT = 6

/**
 * Barras mínimas sem eixo. Toque (ou teclado) seleciona; valores negativos usam a
 * cor de alerta. Com "ocultar valores" ativo, o nome acessível não traz o valor.
 */
export function Sparkbars({
  items,
  label,
  selectedKey,
  onSelect,
  describe,
  currency = 'BRL',
  showSelectedValue = false,
  className,
}: SparkbarsProps) {
  const { hidden } = useValueVisibility()
  const numeric = items.map((item) => Math.abs(Number(item.value)) || 0)
  const peak = Math.max(1, ...numeric)

  const selectedItem = showSelectedValue
    ? items.find((item) => item.key === selectedKey)
    : undefined
  const selectedText = selectedItem
    ? `${selectedItem.name.toLowerCase()} · ${hidden ? '•••' : splitMoney(selectedItem.value, currency, 'never').text}`
    : undefined

  const group = (
    <div
      role="group"
      aria-label={label}
      className={cn('grid items-end gap-1 px-4', selectedText ? undefined : className)}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}
    >
      {items.map((item, index) => {
        const negative = Number(item.value) < 0
        const selected = item.key === selectedKey
        const height = Math.max(MIN_HEIGHT, Math.round(((numeric[index] ?? 0) / peak) * MAX_HEIGHT))
        const formatted = hidden
          ? HIDDEN_VALUE_LABEL.toLowerCase()
          : splitMoney(item.value, currency, 'never').text
        const description = describe ? describe(item, formatted) : `${item.name}: ${formatted}`
        const bar = (
          <>
            <span
              aria-hidden="true"
              style={{ height }}
              className={cn(
                'block w-full max-w-9 rounded-md',
                negative
                  ? selected
                    ? 'bg-danger'
                    : 'bg-danger/30'
                  : selected
                    ? 'bg-ink'
                    : 'bg-line-strong',
              )}
            />
            <span
              aria-hidden="true"
              className={cn(
                'text-[0.75rem]',
                selected ? 'font-semibold text-ink' : 'text-ink-muted',
              )}
            >
              {item.shortLabel}
            </span>
          </>
        )
        const common = 'flex h-[92px] flex-col items-center justify-end gap-1.5'
        return onSelect ? (
          <button
            key={item.key}
            type="button"
            aria-label={description}
            aria-pressed={selected}
            onClick={() => onSelect(item.key)}
            className={cn(
              common,
              'rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
            )}
          >
            {bar}
          </button>
        ) : (
          <div key={item.key} role="img" aria-label={description} className={common}>
            {bar}
          </div>
        )
      })}
    </div>
  )

  if (!selectedText) return group
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <p className="px-4 text-secondary text-ink-muted">{selectedText}</p>
      {group}
    </div>
  )
}
