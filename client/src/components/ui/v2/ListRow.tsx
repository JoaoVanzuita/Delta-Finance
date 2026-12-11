import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

import { TONE_CLASSES, type Tone } from './tones'

export interface ListRowProps {
  /** Ícone Lucide (16 px) dentro do círculo tonal. */
  readonly icon?: ReactNode
  readonly tone?: Tone
  /** Até duas linhas. */
  readonly title: ReactNode
  readonly subtitle?: ReactNode
  /** Normalmente um `<Money bare />`. */
  readonly value?: ReactNode
  readonly onClick?: () => void
  readonly href?: string
  /**
   * Toque longo (500 ms) para entrar no modo seleção. Alternativa de teclado:
   * `Shift+Enter` ou a tecla de menu de contexto.
   */
  readonly onLongPress?: () => void
  /** Seleção em lote: marca a linha e a anuncia como selecionada. */
  readonly selected?: boolean
  /** Linha de baixa ênfase (ex.: não conta nos gastos). */
  readonly muted?: boolean
  /** Mostra o chevron à direita (navegação). */
  readonly chevron?: boolean
  /** Estado de expansão anunciado (`aria-expanded`) na linha-botão. */
  readonly expanded?: boolean
  /** Nome acessível completo quando o texto visível não basta. */
  readonly ariaLabel?: string
  readonly className?: string
}

const LONG_PRESS_MS = 500

/**
 * Linha de lista (`<li>`): ícone tonal, título (2 linhas), subtítulo, valor.
 * Use dentro de `ListSection` ou de um `<ul>`. Raio 0; a divisória vem da lista.
 */
export function ListRow({
  icon,
  tone = 'neutral',
  title,
  subtitle,
  value,
  onClick,
  href,
  onLongPress,
  selected,
  muted,
  chevron,
  expanded,
  ariaLabel,
  className,
}: ListRowProps) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressed = useRef(false)
  const interactive = Boolean(onClick || href || onLongPress)

  function startPress(event: PointerEvent) {
    if (!onLongPress || event.button > 0) return
    longPressed.current = false
    timer.current = setTimeout(() => {
      longPressed.current = true
      onLongPress()
    }, LONG_PRESS_MS)
  }

  function cancelPress() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }

  function handleClick(event: { preventDefault: () => void }) {
    if (longPressed.current) {
      longPressed.current = false
      event.preventDefault()
      return
    }
    onClick?.()
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (!onLongPress) return
    if ((event.key === 'Enter' && event.shiftKey) || event.key === 'ContextMenu') {
      event.preventDefault()
      onLongPress()
    }
  }

  const content = (
    <>
      {icon ? (
        <span
          aria-hidden="true"
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-pill [&>svg]:size-4',
            TONE_CLASSES[tone],
          )}
        >
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className={cn('line-clamp-2 text-copy', muted ? 'text-ink-muted' : 'text-ink')}>
          {title}
        </span>
        {subtitle ? (
          <span className="truncate text-secondary text-ink-muted">{subtitle}</span>
        ) : null}
      </span>
      {value ? (
        <span className={cn('shrink-0 text-copy font-medium', muted && 'text-ink-muted')}>
          {value}
        </span>
      ) : null}
      {chevron ? (
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-faint" />
      ) : null}
    </>
  )

  const base = cn(
    'flex min-h-11 w-full items-center gap-3 px-4 py-2.5',
    selected && 'bg-primary-soft',
    interactive &&
      'cursor-pointer hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus',
    className,
  )

  const pressHandlers = {
    onPointerDown: startPress,
    onPointerUp: cancelPress,
    onPointerLeave: cancelPress,
    onPointerCancel: cancelPress,
    onKeyDown: handleKeyDown,
  }

  return (
    <li className="list-none">
      {href ? (
        <Link
          to={href}
          aria-label={ariaLabel}
          aria-current={selected ? 'true' : undefined}
          className={base}
          onClick={handleClick}
          {...pressHandlers}
        >
          {content}
        </Link>
      ) : onClick || onLongPress ? (
        <button
          type="button"
          aria-label={ariaLabel}
          aria-expanded={expanded}
          aria-pressed={selected === undefined ? undefined : selected}
          className={base}
          onClick={handleClick}
          {...pressHandlers}
        >
          {content}
        </button>
      ) : (
        <div aria-label={ariaLabel} className={base}>
          {content}
        </div>
      )}
    </li>
  )
}
