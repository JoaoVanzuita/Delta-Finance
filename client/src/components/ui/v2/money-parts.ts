import { formatMoney } from '@/lib/format'

export interface MoneyParts {
  /** `−`, `+` ou vazio. */
  readonly sign: string
  /** Símbolo da moeda (`R$`, `US$` ...), vazio quando o valor não é numérico. */
  readonly symbol: string
  /** Parte inteira já agrupada (`12.627`). */
  readonly integer: string
  /** Fração com a vírgula (`,90`), vazio quando não há. */
  readonly cents: string
  /** Texto completo, como lido por quem não enxerga (`−R$ 12.627,90`). */
  readonly text: string
  /** `true` quando o valor não pôde ser interpretado como decimal. */
  readonly fallback: boolean
}

const SPACES = new RegExp('[\\u00a0\\u202f]', 'g')
const PATTERN = /^([+−-]?)\s*([^\d\s+−-]*)\s*([\d.]+)(,\d+)?$/u

/**
 * Separa um valor monetário em sinal, símbolo, inteiro e centavos, reaproveitando
 * `formatMoney` (decimal em texto, sem converter para ponto flutuante).
 */
export function splitMoney(
  value: string | number | null | undefined,
  currency = 'BRL',
  signDisplay: 'auto' | 'always' | 'never' = 'auto',
): MoneyParts {
  const raw = typeof value === 'number' ? String(value) : value
  const text = formatMoney(raw, currency, { signDisplay }).replace(SPACES, ' ')
  const match = PATTERN.exec(text)
  if (!match) {
    return { sign: '', symbol: '', integer: text, cents: '', text, fallback: true }
  }
  return {
    sign: match[1] ?? '',
    symbol: match[2] ?? '',
    integer: match[3] ?? '',
    cents: match[4] ?? '',
    text,
    fallback: false,
  }
}
