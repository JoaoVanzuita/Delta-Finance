/** Rótulos de apresentação do módulo de investimentos. */

export const ASSET_CLASS_LABELS: Record<string, string> = {
  FII: 'Fundos imobiliários',
  ACAO: 'Ações',
  BDR: 'BDRs',
  DERIVATIVO: 'Derivativos',
  RENDA_FIXA: 'Renda fixa',
  FUNDO: 'Fundos',
  ETF: 'ETFs',
  TITULO: 'Títulos e previdência',
  COE: 'COE',
  OUTRO: 'Outros',
}

export const CLASSIFICATION_SOURCE_LABELS: Record<string, string> = {
  PROVIDER: 'Classificação da instituição',
  CODE_HEURISTIC: 'Classificação por código',
  USER: 'Classificação informada por você',
}

export const HOLDING_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativa',
  CLOSED: 'Encerrada',
  PENDING: 'Pendente',
  UNKNOWN: 'Não informada',
}

export const SCOPE_LABELS: Record<string, string> = {
  AVAILABLE: 'Compartilha investimentos',
  NOT_SHARED: 'Não compartilha investimentos',
  PENDING_AUTHORIZATION: 'Autorização pendente',
  UNKNOWN: 'Ainda não verificado',
  ERROR: 'Falha ao verificar',
}

export const SCOPE_HINTS: Record<string, string> = {
  PENDING_AUTHORIZATION:
    'Autorize no aplicativo da instituição e atualize os dados para verificar.',
  UNKNOWN: 'Ainda não verificado. Atualize os dados para verificar.',
  ERROR: 'Não foi possível verificar a cobertura desta conexão.',
}

export const INCOME_SOURCE_LABELS: Record<string, string> = {
  PROVIDER: 'Instituição',
  MANUAL: 'Manual',
  BANK: 'Conta de investimento',
}

/** Rótulo da origem do total; sem proventos não há origem a mostrar. */
export function summarySourceLabel(source: string): string | null {
  if (source === 'MIXED') return 'Mais de uma origem'
  return INCOME_SOURCE_LABELS[source] ?? null
}

export function assetClassLabel(value: string | null | undefined): string {
  if (!value) return 'Outros'
  return ASSET_CLASS_LABELS[value] ?? value
}

export function positionCountLabel(count: number): string {
  return count === 1 ? '1 posição' : `${count} posições`
}
