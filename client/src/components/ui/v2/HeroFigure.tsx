import { useId, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react'

import { cn } from '@/lib/cn'
import { useValueVisibility } from '@/features/dashboard/visibility'

import { Money, type MoneyTone } from './Money'
import { Stat } from './Stat'

export interface HeroFlow {
  /** `in` = entrou (verde, seta para baixo); `out` = saiu (tinta, seta para cima). */
  readonly kind: 'in' | 'out'
  /** Rótulo visível acima do valor (`Entrou`, `Saiu`). */
  readonly label: string
  readonly value: string | number | null | undefined
  /** Quando presente, o fluxo vira link (ex.: `Entrou` abre o Extrato só com entradas). */
  readonly href?: string
}

export interface HeroFigureProps {
  /** Legenda curta acima do número (`Sobrou`, `Ainda pode gastar`). */
  readonly caption: string
  readonly value: string | number | null | undefined
  readonly currency?: string
  readonly tone?: MoneyTone
  /** Entradas e saídas em uma linha, com rótulo, ícone e valor. */
  readonly flows?: readonly HeroFlow[]
  /** Linha de apoio livre abaixo do número (ex.: barra de limite). */
  readonly children?: ReactNode
  /** Mostra o botão de ocultar/mostrar valores (usa o contexto de privacidade). */
  readonly visibilityToggle?: boolean
  readonly className?: string
}

/**
 * Número principal da tela: legenda curta, valor de 48 px (56 no desktop) e, se houver,
 * entradas e saídas em uma linha. Um por tela.
 */
export function HeroFigure({
  caption,
  value,
  currency,
  tone = 'ink',
  flows,
  children,
  visibilityToggle = false,
  className,
}: HeroFigureProps) {
  const captionId = useId()
  const { hidden, toggle } = useValueVisibility()

  return (
    <section aria-labelledby={captionId} className={cn('px-6 pb-2 pt-3', className)}>
      <div className="flex items-center justify-between">
        <span id={captionId} className="text-secondary text-ink-muted">
          {caption}
        </span>
        {visibilityToggle ? (
          <button
            type="button"
            onClick={toggle}
            aria-pressed={hidden}
            aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'}
            className="-mr-3 flex size-11 items-center justify-center rounded-pill text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {hidden ? (
              <EyeOff aria-hidden="true" className="size-5" />
            ) : (
              <Eye aria-hidden="true" className="size-5" />
            )}
          </button>
        ) : null}
      </div>
      <p className={cn('text-hero -mt-1', visibilityToggle ? '' : 'mt-0')}>
        <Money value={value} currency={currency} tone={tone} size="hero" />
      </p>
      {flows && flows.length > 0 ? (
        <dl className="mt-3 flex gap-5 text-copy">
          {flows.map((flow) => (
            <Stat
              key={flow.kind + flow.label}
              label={flow.label}
              href={flow.href}
              tone={flow.kind === 'in' ? 'income' : 'ink'}
              value={<FlowFigure flow={flow} currency={currency} />}
              className="min-h-11"
            />
          ))}
        </dl>
      ) : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </section>
  )
}

function FlowFigure({ flow, currency }: { readonly flow: HeroFlow; readonly currency?: string }) {
  const Arrow = flow.kind === 'in' ? ArrowDown : ArrowUp
  return (
    <span className="flex items-center">
      <Arrow aria-hidden="true" className="mr-1.5 size-4" strokeWidth={2.2} />
      <Money
        value={flow.value}
        currency={currency}
        bare
        tone={flow.kind === 'in' ? 'income' : 'ink'}
      />
    </span>
  )
}
