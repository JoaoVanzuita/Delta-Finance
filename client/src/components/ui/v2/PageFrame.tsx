import type { ReactNode, Ref } from 'react'

import { cn } from '@/lib/cn'

export interface PageFrameProps {
  /** `narrow` (48rem) para a maioria das páginas; `wide` (72rem) para Início e Patrimônio. */
  readonly width: 'narrow' | 'wide'
  readonly children: ReactNode
  readonly className?: string
  readonly ref?: Ref<HTMLDivElement>
}

/** Moldura única de página: largura máxima e centralização. */
export function PageFrame({ width, children, className, ref }: PageFrameProps) {
  return (
    <div
      ref={ref}
      className={cn('mx-auto w-full', width === 'wide' ? 'max-w-6xl' : 'max-w-3xl', className)}
    >
      {children}
    </div>
  )
}
