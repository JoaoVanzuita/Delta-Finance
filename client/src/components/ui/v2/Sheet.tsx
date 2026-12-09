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
  readonly busy?: boolean
  readonly initialFocusRef?: RefObject<HTMLElement | null>
  readonly className?: string
  readonly bodyClassName?: string
}

/**
 * Folha do design system v2: sobe do rodapé no celular (cantos de cima arredondados,
 * alça) e vira painel lateral à direita a partir de 1024 px. Mesma base acessível de
 * `Dialog` e `Drawer`: portal, fundo inerte, foco preso, Escape e retorno de foco.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  dismissible = true,
  busy = false,
  initialFocusRef,
  className,
  bodyClassName,
}: SheetProps) {
  return (
    <OverlayPanel
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={footer}
      dismissible={dismissible}
      busy={busy}
      initialFocusRef={initialFocusRef}
      portalClassName="flex items-end justify-center lg:items-stretch lg:justify-end"
      panelClassName={cn(
        'sheet-panel max-h-[92dvh] w-full rounded-t-sheet lg:max-h-none lg:h-full lg:max-w-[22.5rem] lg:rounded-none lg:rounded-l-sheet',
        className,
      )}
      bodyClassName={bodyClassName}
      footerClassName="border-t border-divider bg-surface-raised px-5 py-4"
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
