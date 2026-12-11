import { cn } from '@/lib/cn'
import { HIDDEN_VALUE_LABEL, useValueVisibility } from '@/features/dashboard/visibility'

import { splitMoney } from './money-parts'

export type MoneyTone = 'ink' | 'income' | 'danger' | 'muted'

const TONES: Record<MoneyTone, string> = {
  ink: 'text-ink',
  income: 'text-income',
  danger: 'text-danger',
  muted: 'text-ink-muted',
}

export interface MoneyProps {
  /** Decimal em texto (`"12627.90"`), como vem da API. */
  readonly value: string | number | null | undefined
  readonly currency?: string
  /** `always` mostra `+` nas entradas; `never` omite o sinal; padrão: só `−`. */
  readonly signDisplay?: 'auto' | 'always' | 'never'
  readonly tone?: MoneyTone
  /** `hero` escala `R$` e centavos para o número principal (48/56 px). */
  readonly size?: 'inline' | 'hero'
  /** Omite o `R$` visual (linhas de lista); o leitor de tela ainda ouve a moeda. */
  readonly bare?: boolean
  /** Esconde os centavos visualmente (resumos); o leitor de tela ainda ouve tudo. */
  readonly hideCents?: boolean
  /** Campo em que a pessoa digita: mostra o valor mesmo com "ocultar valores". */
  readonly reveal?: boolean
  readonly className?: string
}

/**
 * Valor monetário do design system v2.
 *
 * - `R$` e centavos atenuados (cor `ink-faint`, menores), algarismos tabulares;
 * - o leitor de tela lê o valor completo uma única vez (nó `sr-only`); as partes
 *   visuais ficam em `aria-hidden`;
 * - com "ocultar valores" ativo, nem o texto visível nem o nome acessível trazem o valor.
 */
export function Money({
  value,
  currency = 'BRL',
  signDisplay = 'auto',
  tone = 'ink',
  size = 'inline',
  bare = false,
  hideCents = false,
  reveal = false,
  className,
}: MoneyProps) {
  const { hidden: masked } = useValueVisibility()
  const hidden = masked && !reveal
  const hero = size === 'hero'
  const parts = splitMoney(value, currency, signDisplay)

  return (
    <span
      className={cn(
        'numeric inline-flex items-baseline whitespace-nowrap',
        hero && 'gap-1 font-[650] leading-[1.05] tracking-[-0.03em]',
        TONES[tone],
        className,
      )}
      data-hidden-money={hidden ? 'true' : undefined}
    >
      <span className="sr-only">{hidden ? HIDDEN_VALUE_LABEL : parts.text}</span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {hidden ? (
          <span>{bare ? '••••' : 'R$ ••••'}</span>
        ) : parts.fallback ? (
          // Texto de fallback ("Não informado") no tamanho do herói estouraria 360 px.
          <span className={cn(hero && 'text-money-hero-unit font-medium text-ink-muted')}>
            {parts.text}
          </span>
        ) : (
          <>
            {parts.sign ? <span>{parts.sign}</span> : null}
            {bare || !parts.symbol ? null : (
              <span
                className={cn(
                  'font-medium text-ink-faint',
                  hero ? 'mr-1 text-money-hero-sign' : 'mr-[0.3em] text-money-sign',
                )}
              >
                {parts.symbol}
              </span>
            )}
            <span>{parts.integer}</span>
            {hideCents || !parts.cents ? null : (
              <span className={cn(hero && 'font-medium text-ink-faint text-money-hero-unit')}>
                {parts.cents}
              </span>
            )}
          </>
        )}
      </span>
    </span>
  )
}
