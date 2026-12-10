import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react'

import { cn } from '@/lib/cn'
import { useValueVisibility } from '@/features/dashboard/visibility'

import { Money, type MoneyTone } from './Money'

export interface HeroFlow {
  /** `in` = entrou (verde, seta para baixo); `out` = saiu (tinta, seta para cima). */
  readonly kind: 'in' | 'out'
  /** Rótulo lido por leitor de tela (`Entrou`, `Saiu`); não aparece na tela. */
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
  /** Entradas e saídas em uma linha, só com ícone e valor. */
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
        <ul className="mt-3 flex gap-5 text-copy">
          {flows.map((flow) => (
            <li
              key={flow.kind + flow.label}
              className={cn('flex items-center', flow.kind === 'in' ? 'text-income' : 'text-ink')}
            >
              {flow.href ? (
                <Link
                  to={flow.href}
                  className="-my-3 flex min-h-11 items-center rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <FlowFigure flow={flow} currency={currency} />
                </Link>
              ) : (
                <FlowFigure flow={flow} currency={currency} />
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </section>
  )
}

function FlowFigure({ flow, currency }: { readonly flow: HeroFlow; readonly currency?: string }) {
  return (
    <>
      {flow.kind === 'in' ? (
        <ArrowDown aria-hidden="true" className="mr-1.5 size-4" strokeWidth={2.2} />
      ) : (
        <ArrowUp aria-hidden="true" className="mr-1.5 size-4" strokeWidth={2.2} />
      )}
      <span className="sr-only">{flow.label}</span>
      <Money
        value={flow.value}
        currency={currency}
        bare
        tone={flow.kind === 'in' ? 'income' : 'ink'}
      />
    </>
  )
}
