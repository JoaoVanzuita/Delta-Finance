import { useId } from 'react'
import type { ReactNode } from 'react'

import { ChevronDown } from 'lucide-react'

import { cn } from '@/lib/cn'

export interface DisclosureProps {
  /** Rótulo do gatilho; é o nome acessível da região recolhida. */
  readonly title: string
  /** Estado atual. O componente é controlado: quem usa decide o que é aberto. */
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** Conteúdo revelado. Ausente ou vazio mostra o estado vazio explícito. */
  readonly children?: ReactNode
  /** Texto do estado vazio. Nunca um espaço em branco sem explicação. */
  readonly emptyMessage?: string
  /** Linha de contexto exibida ao lado do título, como contagem ou origem. */
  readonly hint?: string
  readonly className?: string
}

/**
 * Bloco recolhível controlado para conteúdo de apoio.
 *
 * O gatilho mantém o foco do teclado ao abrir e fechar, declara `aria-expanded` e aponta
 * `aria-controls` para a região revelada. O alvo de toque respeita 44 px e a região usa
 * `role="group"` com o título como nome acessível, para que o leitor de tela anuncie o
 * conteúdo como um bloco nomeado, e não como texto solto.
 */
export function Disclosure({
  title,
  open,
  onOpenChange,
  children,
  emptyMessage = 'Nenhuma informação disponível.',
  hint,
  className,
}: DisclosureProps) {
  const regionId = useId()
  const hasContent = children !== undefined && children !== null && children !== false
  return (
    <div className={cn('rounded-card border border-line bg-surface', className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => onOpenChange(!open)}
        className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-copy font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
      >
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span>{title}</span>
          {hint ? <span className="text-secondary font-normal text-ink-muted">{hint}</span> : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-ink-muted transition-transform motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </button>
      <div
        id={regionId}
        role="group"
        aria-label={title}
        hidden={!open}
        className="border-t border-line px-3 py-3 text-copy text-ink"
      >
        {hasContent ? children : <p className="text-secondary text-ink-muted">{emptyMessage}</p>}
      </div>
    </div>
  )
}
