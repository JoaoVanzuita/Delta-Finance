import type { ReactNode, RefObject } from 'react'

import { OverlayPanel } from '@/components/ui/overlay-panel'
import { cn } from '@/lib/cn'

export interface SheetProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly title: string
  readonly description?: ReactNode
  readonly children: ReactNode
  readonly footer?: ReactNode
  readonly dismissible?: boolean
  readonly closeOnEscape?: boolean
  readonly size?: 'sm' | 'md' | 'lg'
  readonly busy?: boolean
  readonly initialFocusRef?: RefObject<HTMLElement | null>
  readonly className?: string
  readonly bodyClassName?: string
  /** Acrescenta classes ao rodapé (ex.: alinhar ações à direita). */
  readonly footerClassName?: string
}

const sizes = {
  sm: 'lg:max-w-[var(--sheet-w-sm)]',
  md: 'lg:max-w-[var(--sheet-w-md)]',
  lg: 'lg:max-w-[var(--sheet-w-lg)]',
} as const

/**
 * Folha do design system v2: sobe do rodapé no celular (cantos de cima arredondados,
 * alça) e vira painel centralizado a partir de 1024 px. Mesma base acessível de
 * `Dialog`: portal, fundo inerte, foco preso, Escape e retorno de foco.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
  closeOnEscape = true,
  busy = false,
  initialFocusRef,
  className,
  bodyClassName,
  footerClassName,
}: SheetProps) {
  return (
    <OverlayPanel
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={footer}
      dismissible={dismissible}
      closeOnEscape={closeOnEscape}
      busy={busy}
      initialFocusRef={initialFocusRef}
      portalClassName="flex items-end justify-center lg:items-center lg:justify-center"
      panelClassName={cn(
        'sheet-panel max-h-[var(--sheet-max-h-sm)] w-full rounded-t-sheet lg:max-h-[var(--sheet-max-h)] lg:rounded-panel',
        sizes[size],
        className,
      )}
      bodyClassName={bodyClassName}
      footerClassName={cn('border-t border-divider bg-surface-raised px-5 py-4', footerClassName)}
      topSlot={
        <span
          aria-hidden="true"
          className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-pill bg-line-strong lg:hidden"
        />
      }
    >
      {children}
    </OverlayPanel>
  )
}
