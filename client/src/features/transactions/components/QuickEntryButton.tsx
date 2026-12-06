import { Plus } from 'lucide-react'

import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { useQuickEntry } from './QuickEntryProvider'

/**
 * Acionador global de criação.
 *
 * Abaixo de 768 px o botão flutua acima da barra inferior, respeitando a safe
 * area. A partir de 768 px, “Novo” aparece no cabeçalho. Apenas um dos dois é
 * montado por largura.
 */
export function QuickEntryButton() {
  const { open, isOpen } = useQuickEntry()
  const mobile = useMediaQuery('(max-width: 767px)', false)

  if (mobile) {
    return (
      <button
        type="button"
        aria-label="Novo lançamento"
        title="Novo lançamento"
        onClick={open}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={cn(
          'fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 inline-flex size-14 items-center justify-center rounded-pill',
          'bg-primary text-on-primary shadow-[var(--shadow-overlay)]',
          'transition-transform duration-[var(--motion-fast)] ease-[var(--ease-standard)] active:scale-95',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
        )}
      >
        <Plus aria-hidden="true" className="size-6" />
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={open}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      className={cn(
        'inline-flex min-h-11 items-center gap-2 rounded-control bg-primary px-3 text-body-sm font-semibold text-on-primary',
        'transition-colors duration-[var(--motion-fast)] ease-[var(--ease-standard)] hover:bg-primary-strong',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
      )}
    >
      <Plus aria-hidden="true" className="size-4" />
      Novo
    </button>
  )
}
