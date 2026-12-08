/** Formatação e rótulos de metas; valores autoritativos vêm do servidor. */
import { formatDate as formatDateShared, formatMoney as formatMoneyShared } from '@/lib/format'

export function formatMoney(value: string | null | undefined): string {
  return formatMoneyShared(value, 'BRL')
}

export function formatDate(value: string | null | undefined): string {
  return formatDateShared(value, { fallback: 'Sem prazo' })
}

export function formatMonth(value: string): string {
  const [year, month] = value.split('-')
  if (!year || !month) return value
  return `${month}/${year}`
}

export const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativa',
  ACHIEVED: 'Concluída',
  PAUSED: 'Pausada',
  ARCHIVED: 'Arquivada',
  OVERDUE: 'Prazo vencido',
  CHANGED: 'Alterada',
}

export const SOURCE_LABELS: Record<string, string> = {
  ACCOUNT: 'Conta',
  INVESTMENT: 'Investimento',
  MANUAL: 'Valor manual',
}

export const QUALITY_LABELS: Record<string, string> = {
  AVAILABLE: 'Valor atualizado',
  STALE: 'Valor desatualizado',
  FROZEN: 'Valor congelado',
  UNAVAILABLE: 'Valor indisponível',
}

export const MIGRATION_NOTICE_MESSAGES: Record<string, string> = {
  NET_WORTH:
    'Esta meta acompanhava o patrimônio líquido. O progresso anterior foi preservado como valor manual e pode ser atualizado por você.',
  ALLOCATION_PATTERN:
    'Esta meta usava uma regra de alocação que não corresponde a uma fonte única. O progresso anterior foi preservado como valor manual.',
  SOURCE_INELIGIBLE:
    'A fonte desta meta não está mais disponível para acompanhamento automático. O progresso anterior foi preservado como valor manual.',
  SOURCE_IN_USE:
    'Outra meta mais antiga já acompanha esta fonte. O progresso anterior desta meta foi preservado como valor manual.',
}
