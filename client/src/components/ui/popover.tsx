import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'

import { cn } from '@/lib/cn'

export interface PopoverTriggerState {
  readonly open: boolean
  readonly id: string
  readonly toggle: () => void
  readonly triggerRef: RefObject<HTMLButtonElement | null>
}

export interface PopoverCloseState {
  readonly close: () => void
}

export interface PopoverProps {
  readonly label: string
  readonly trigger: (state: PopoverTriggerState) => ReactNode
  readonly children: ReactNode | ((state: PopoverCloseState) => ReactNode)
  readonly align?: 'start' | 'end'
  readonly placement?: 'top' | 'bottom'
  readonly className?: string
}

/**
 * Popover para filtros/menus compactos. Fecha ao clicar fora e com Escape,
 * devolvendo o foco ao gatilho. Não é um dialog modal.
 */
export function Popover({
  label,
  trigger,
  children,
  align = 'end',
  placement = 'bottom',
  className,
}: PopoverProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // Ajustes de colisão com a viewport, medidos ao abrir.
  const [shiftX, setShiftX] = useState(0)
  const [flipped, setFlipped] = useState(false)

  useLayoutEffect(() => {
    if (!open) return
    const panel = panelRef.current
    if (!panel) return
    const rect = panel.getBoundingClientRect()
    const margin = 8
    const width = window.innerWidth
    const height = window.innerHeight
    // Já medido com o deslocamento atual: corrige só o que ainda estoura.
    if (rect.right > width - margin) setShiftX(width - margin - rect.right)
    else if (rect.left < margin) setShiftX(margin - rect.left)
    const triggerRect = rootRef.current?.getBoundingClientRect()
    if (triggerRect) {
      const below = placement === 'bottom'
      const overflows = below ? rect.bottom > height - margin : rect.top < margin
      const roomOpposite = below ? triggerRect.top : height - triggerRect.bottom
      if (overflows && roomOpposite > rect.height) setFlipped(true)
    }
  }, [open, placement])

  useEffect(() => {
    if (!open) {
      return
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    const first = panelRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    first?.focus()
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      {trigger({
        open,
        id,
        toggle: () => {
          // Cada abertura mede de novo, sem herdar o ajuste da anterior.
          setShiftX(0)
          setFlipped(false)
          setOpen((current) => !current)
        },
        triggerRef,
      })}
      {open ? (
        <div
          ref={panelRef}
          id={id}
          role="dialog"
          aria-label={label}
          className={cn(
            'absolute z-40 min-w-56 rounded-card border border-line',
            'bg-surface-raised p-3 shadow-[var(--shadow-overlay)]',
            align === 'end' ? 'right-0' : 'left-0',
            (placement === 'top') !== flipped ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
          style={shiftX ? { transform: `translateX(${shiftX}px)` } : undefined}
        >
          {typeof children === 'function' ? children({ close: () => setOpen(false) }) : children}
        </div>
      ) : null}
    </div>
  )
}
