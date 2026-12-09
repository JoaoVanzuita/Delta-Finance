/** Converte os dígitos do teclado (centavos) em decimal em texto (`"4290"` → `"42.90"`). */
export function digitsToDecimal(digits: string): string {
  const clean = digits.replace(/\D/g, '').replace(/^0+(?=\d)/, '') || '0'
  const padded = clean.padStart(3, '0')
  return `${padded.slice(0, -2)}.${padded.slice(-2)}`
}
