import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * Pares de contraste críticos do sistema (Design system v2).
 *
 * Os valores são lidos de `tokens.css` (sem espelho manual), então ajustar uma cor sem
 * conferir o contraste quebra aqui. axe cobre a UI renderizada; este teste cobre o que o
 * jsdom não resolve (CSS).
 */
const css = readFileSync(join(process.cwd(), 'src/styles/tokens.css'), 'utf8')

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector)
  const open = css.indexOf('{', start)
  const close = css.indexOf('\n}', open)
  const body = css.slice(open + 1, close)
  const out: Record<string, string> = {}
  for (const match of body.matchAll(/--df-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)) {
    out[match[1]!] = match[2]!
  }
  return out
}

const THEMES = {
  claro: block(":root,\n[data-theme='light']"),
  escuro: block("[data-theme='dark']"),
} as const

const TONES = ['blue', 'orange', 'green', 'violet', 'rose', 'sky', 'neutral']

interface Pair {
  readonly fg: string
  readonly bg: string
  readonly min: number
}

const PAIRS: readonly Pair[] = [
  ...['surface', 'canvas'].flatMap((bg) => [
    { fg: 'ink', bg, min: 4.5 },
    { fg: 'ink-muted', bg, min: 4.5 },
    { fg: 'ink-faint', bg, min: 4.5 },
    { fg: 'income', bg, min: 4.5 },
    { fg: 'danger', bg, min: 4.5 },
    { fg: 'primary', bg, min: 4.5 },
  ]),
  { fg: 'on-primary', bg: 'primary', min: 4.5 },
  { fg: 'attention', bg: 'attention-soft', min: 4.5 },
  { fg: 'focus', bg: 'surface', min: 3 },
  { fg: 'focus', bg: 'canvas', min: 3 },
  { fg: 'line-strong', bg: 'surface', min: 1.4 },
  ...TONES.map((tone) => ({ fg: `tone-${tone}`, bg: `tone-${tone}-soft`, min: 3 })),
]

function channel(value: number): number {
  const normalized = value / 255
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const clean = hex.replace('#', '')
  const red = Number.parseInt(clean.slice(0, 2), 16)
  const green = Number.parseInt(clean.slice(2, 4), 16)
  const blue = Number.parseInt(clean.slice(4, 6), 16)
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
}

function contrastRatio(foreground: string, background: string): number {
  const first = luminance(foreground)
  const second = luminance(background)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

describe('contraste dos papéis de cor (tokens.css)', () => {
  for (const [theme, tokens] of Object.entries(THEMES)) {
    for (const pair of PAIRS) {
      it(`${theme}: ${pair.fg} sobre ${pair.bg} ≥ ${pair.min}:1`, () => {
        const fg = tokens[pair.fg]
        const bg = tokens[pair.bg]
        if (!fg || !bg) throw new Error(`token ausente: ${pair.fg} ou ${pair.bg}`)
        expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(pair.min)
      })
    }
  }
})
