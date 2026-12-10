import { currentCivilMonth } from '@/lib/format'

/** Mês anterior ao corrente: o limite vale daqui em diante, então a escolha precisa ser explícita. */
export function isPastMonth(month: string): boolean {
  return month < currentCivilMonth()
}
