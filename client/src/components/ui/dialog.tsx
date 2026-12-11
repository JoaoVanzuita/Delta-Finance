import type { ReactNode, RefObject } from 'react'

import { Sheet } from './v2/Sheet'

const sizes = { sm: 'sm', md: 'md', lg: 'lg', xl: 'lg' } as const

export interface DialogProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly title: string
  readonly description?: ReactNode
  readonly children: ReactNode
  readonly size?: keyof typeof sizes
  readonly dismissible?: boolean
  readonly closeOnEscape?: boolean
  /** Enquanto ocupado, fecha apenas quando a operação terminar. */
  readonly busy?: boolean
  readonly initialFocusRef?: RefObject<HTMLElement | null>
  readonly className?: string
  readonly bodyClassName?: string
  readonly footer?: ReactNode
}

/**
 * Compatibilidade com os usos antigos: delega ao `Sheet`, a única primitiva de overlay.
 * Mantém a API (`size`, `footer`, `closeOnEscape`) e as ações do rodapé à direita.
 */
export function Dialog({ size = 'md', ...props }: DialogProps) {
  return (
    <Sheet
      {...props}
      size={sizes[size]}
      footerClassName="flex flex-wrap items-center justify-end gap-2"
    />
  )
}
