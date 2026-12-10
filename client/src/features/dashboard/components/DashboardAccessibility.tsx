import { useState, type ReactNode } from 'react'

/**
 * Região viva única para anunciar mudanças de mês, ocultação e erro. A primeira mensagem não é
 * anunciada nem renderizada: o conteúdo inicial já está visível na tela.
 */
export function DashboardLiveRegion({ message }: { message: string }) {
  const [first] = useState(message)
  const [changed, setChanged] = useState(false)
  if (!changed && message !== first) setChanged(true)
  return (
    <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {changed ? message : ''}
    </p>
  )
}

interface DashboardSectionProps {
  readonly id: string
  readonly title: string
  readonly description?: string
  readonly actions?: ReactNode
  readonly children: ReactNode
}

/**
 * Seção semântica com título associado.
 *
 * Mantém um landmark por assunto e garante que a navegação por cabeçalhos encontre
 * cada bloco do dashboard.
 */
export function DashboardSection({
  id,
  title,
  description,
  actions,
  children,
}: DashboardSectionProps) {
  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id={`${id}-heading`} className="text-section-title font-semibold text-ink">
            {title}
          </h2>
          {description ? (
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">{description}</p>
          ) : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}
