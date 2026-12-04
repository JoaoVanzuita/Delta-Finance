import { expect } from 'vitest'

const FORBIDDEN =
  /inventad|não inventa|não é tratada como zero|nada é alterado|total autoritativo|domínio|frescor|evidência|consentimento|snapshot|perímetro|índice|atribuição|quitação|recorte|fallback|backfill|taxonomia/i

/** Asserts negativos de copy comuns às superfícies de proventos. */
export function expectPlainCopy(element: HTMLElement): void {
  const text = element.textContent ?? ''
  expect(text).not.toMatch(FORBIDDEN)
  expect(text).not.toMatch(/\((ões|s|ns)\)/)
}
