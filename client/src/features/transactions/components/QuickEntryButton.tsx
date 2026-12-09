import { Plus } from 'lucide-react'

import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { useQuickEntry } from './QuickEntryProvider'

export interface QuickEntryButtonProps {
  /**
   * `bar`: “+” central elevado da barra inferior (abaixo de 768 px).
   * `sidebar`: “Novo” da lateral (a partir de 768 px; só ícone no trilho).
   */
  readonly placement: 'bar' | 'sidebar'
}

/**
 * Acionador global de criação (feature 026).
 *
 * Cada posição só é montada na sua largura, então há sempre um único acionador
 * no DOM.
 */
export function QuickEntryButton({ placement }: QuickEntryButtonProps) {
  const { open, isOpen } = useQuickEntry()
  const mobile = useMediaQuery('(max-width: 767px)', false)

  if (placement === 'bar') {
    if (!mobile) return null
    return (
      <button
        type="button"
        aria-label="Novo lançamento"
        title="Novo lançamento"
        onClick={open}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={cn(
          'mx-auto -mt-5 inline-flex size-14 items-center justify-center rounded-pill',
          'bg-primary text-on-primary shadow-[var(--shadow-overlay)] ring-4 ring-surface',
          'transition-transform duration-[var(--motion-fast)] ease-[var(--ease-standard)] active:scale-95',
          'focus-visible:outline-none focus-visible:ring-focus',
        )}
      >
        <Plus aria-hidden="true" className="size-6" />
      </button>
    )
  }

  if (mobile) return null
  return (
    <button
      type="button"
      onClick={open}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      title="Novo (N)"
      className={cn(
        'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control bg-primary px-3 text-body-sm font-semibold text-on-primary',
        'transition-colors duration-[var(--motion-fast)] ease-[var(--ease-standard)] hover:bg-primary-strong',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
      )}
    >
      <Plus aria-hidden="true" className="size-4 shrink-0" />
      <span className="md:sr-only lg:not-sr-only">Novo</span>
    </button>
  )
}
