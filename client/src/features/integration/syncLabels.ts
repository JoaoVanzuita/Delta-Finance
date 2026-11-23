import type { Connection, ConnectionOverallQuality, Integration, SyncRun } from '@/lib/api/finance'
import { formatDateTime as formatDateTimeShared } from '@/lib/format'

export const connectionStatusLabels: Record<string, string> = {
  INCOMPLETE: 'Configuração incompleta',
  ACTIVE: 'Conectado',
  SYNCING: 'Sincronizando',
  SYNCED: 'Sincronizada',
  CREDENTIAL_FAILURE: 'Credenciais recusadas',
  ACTION_REQUIRED: 'Ação necessária',
  AUTHORIZATION_EXPIRED: 'Autorização expirada',
  ITEM_UNAVAILABLE: 'Conexão indisponível',
}

export const qualityStateLabels: Record<string, string> = {
  UPDATED: 'Provedor atualizado',
  POSSIBLY_OUTDATED: 'Provedor possivelmente desatualizado',
  UNKNOWN: 'Frescor da origem desconhecido',
  IMPORT_PENDING: 'Importação pendente',
  PARTIAL: 'Importação parcial',
  TEMPORARY_ERROR: 'Erro temporário',
  ACTION_REQUIRED: 'Ação necessária',
  NO_DATA: 'Sem dados',
}

export const qualityActionLabels: Record<string, string> = {
  NONE: 'Nenhuma ação necessária',
  COMPLETE_CONNECTION: 'Completar configuração',
  REAUTHORIZE_MEU_PLUGGY: 'Reautorizar no Meu Pluggy',
  UPDATE_ITEM_ID: 'Atualizar código da conexão',
  CHECK_CREDENTIALS: 'Revisar credenciais',
  AUTHORIZE_AT_BANK: 'Autorizar produtos no banco',
  WAIT_AUTOMATIC_RETRY: 'Aguardar nova tentativa automática',
  WAIT_IMPORT: 'Aguardar importação',
  CHECK_AVAILABLE_DATA: 'Verificar dados disponíveis',
}

export const productLabels: Record<string, string> = {
  ACCOUNTS: 'Contas',
  CREDIT_CARDS: 'Cartões',
  TRANSACTIONS: 'Transações',
  INVESTMENTS: 'Investimentos',
}

export const originAvailabilityLabels: Record<string, string> = {
  AVAILABLE: 'Disponível',
  PARTIAL: 'Parcialmente disponível',
  PENDING_AUTHORIZATION: 'Aguardando autorização',
  UNAVAILABLE: 'Indisponível',
  TEMPORARILY_UNAVAILABLE: 'Temporariamente indisponível',
  NOT_SHARED: 'Não compartilhado neste consentimento',
  UNKNOWN: 'Desconhecido',
  ERROR: 'Erro de verificação',
  NOT_APPLICABLE: 'Não se aplica',
}

export const importStatusLabels: Record<string, string> = {
  IMPORTED: 'Importado',
  PENDING: 'Pendente',
  PARTIAL: 'Parcial',
  FAILED: 'Falhou',
  EMPTY: 'Sem novidades',
  NOT_STARTED: 'Não iniciado',
  UNKNOWN: 'Desconhecido',
}

export const coverageStateLabels: Record<string, string> = {
  COMPLETE: 'Cobertura completa',
  PARTIAL: 'Cobertura parcial',
  UNKNOWN: 'Cobertura desconhecida',
  ERROR: 'Cobertura com erro de verificação',
}

export function qualityTone(state: string | null | undefined): SyncTone {
  if (state === 'UPDATED') return 'positive'
  if (state === 'ACTION_REQUIRED' || state === 'TEMPORARY_ERROR' || state === 'PARTIAL') {
    return 'attention'
  }
  return 'neutral'
}

export function qualityVariant(state: string | null | undefined): 'income' | 'warning' | 'neutral' {
  const tone = qualityTone(state)
  return tone === 'positive' ? 'income' : tone === 'attention' ? 'warning' : 'neutral'
}

export const syncRunStatusLabels: Record<SyncRun['status'], string> = {
  SUCCESS: 'Concluída',
  EMPTY: 'Sem novidades',
  PARTIAL: 'Parcial',
  AUTH_ERROR: 'Falha de autorização',
  RATE_LIMITED: 'Limite do provedor',
  TIMEOUT: 'Tempo esgotado',
  FAILED: 'Falha',
}

export type SyncTone = 'positive' | 'attention' | 'neutral'

export function connectionTone(status: string): SyncTone {
  if (status === 'SYNCED' || status === 'ACTIVE') return 'positive'
  if (
    status === 'AUTHORIZATION_EXPIRED' ||
    status === 'CREDENTIAL_FAILURE' ||
    status === 'ACTION_REQUIRED' ||
    status === 'ITEM_UNAVAILABLE'
  ) {
    return 'attention'
  }
  return 'neutral'
}

export function syncRunTone(status: string): SyncTone {
  if (status === 'SUCCESS') return 'positive'
  if (status === 'EMPTY') return 'neutral'
  return 'attention'
}

const ACTION_STATUSES = new Set([
  'AUTHORIZATION_EXPIRED',
  'CREDENTIAL_FAILURE',
  'ACTION_REQUIRED',
  'ITEM_UNAVAILABLE',
])

/** Falhas que dependem de uma ação do usuário (reautorizar, revisar credenciais). */
export function requiresUserAction(status: string): boolean {
  return ACTION_STATUSES.has(status)
}

/** Falhas temporárias do provedor: não exigem mudança de credencial. */
const TRANSIENT_ERRORS = new Set(['RATE_LIMITED', 'TIMEOUT', 'PROVIDER_UNAVAILABLE'])

export function isTransientError(code: string | null | undefined): boolean {
  return Boolean(code && TRANSIENT_ERRORS.has(code))
}

const ERROR_MESSAGES: Record<string, string> = {
  USER_AUTHORIZATION_EXPIRED:
    'Renove a autorização anual da aplicação no Meu Pluggy e atualize o código da conexão.',
  CONSENT_EXPIRED:
    'O consentimento bancário expirou. Reautorize a conexão no Meu Pluggy e atualize o código da conexão.',
  LOGIN_ERROR: 'Houve erro de login na instituição. Reabra a conexão no Meu Pluggy.',
  CREDENTIAL_FAILURE: 'Client ID ou Client Secret recusados. Revise as credenciais.',
  RATE_LIMITED: 'O provedor limitou requisições; a próxima sincronização tentará novamente.',
  TIMEOUT: 'O provedor demorou para responder; os dados já importados continuam disponíveis.',
  PROVIDER_UNAVAILABLE: 'Provedor temporariamente indisponível; os dados já importados continuam.',
  CONNECTION_UNAVAILABLE:
    'A conexão não está disponível; reautorize e atualize o código da conexão.',
  ITEM_UNAVAILABLE: 'A conexão não está disponível; reautorize e atualize o código da conexão.',
  IMPORT_FAILED: 'A importação falhou; os dados anteriores foram preservados.',
}

/**
 * Mensagem de usuário para um diagnóstico do provedor.
 *
 * Códigos desconhecidos não viram mensagem principal: o código aparece apenas
 * como detalhe técnico para suporte.
 */
export function errorMessage(code: string | null | undefined): string {
  if (!code) return 'Sem detalhes adicionais.'
  return (
    ERROR_MESSAGES[code] ?? 'Não foi possível concluir a operação. Consulte os detalhes técnicos.'
  )
}

export function formatDateTime(value: string | null | undefined): string {
  return formatDateTimeShared(value, { fallback: 'não informado' })
}

export function formatOptionalDateTime(
  value: string | null | undefined,
  fallback = 'não se aplica',
): string {
  return formatDateTimeShared(value, { fallback })
}

export interface OverallSyncState {
  readonly label: string
  readonly detail: string
  readonly tone: SyncTone
}

/**
 * Estado geral a partir de todas as conexões relevantes, não apenas da primeira
 * integração retornada.
 */
export const qualityReasonLabels: Record<string, string> = {
  PROVIDER_TIMESTAMP_MISSING:
    'O provedor não informou quando os dados da origem foram sincronizados.',
  PROVIDER_TIMESTAMP_IN_FUTURE:
    'O provedor informou uma sincronização no futuro; a evidência é inconsistente.',
  COVERAGE_UNKNOWN: 'A cobertura dos produtos ainda não pôde ser verificada.',
  NOT_YET_VERIFIED: 'A conexão ainda não produziu evidência suficiente de frescor.',
  NO_CONNECTIONS: 'Nenhuma conexão cadastrada ainda.',
}

export function qualityReasonMessage(code: string | null | undefined): string {
  if (!code) return 'A evidência de frescor é insuficiente.'
  return qualityReasonLabels[code] ?? 'A evidência de frescor é insuficiente.'
}

export function overallSyncState(
  integration: Integration | undefined,
  connections: readonly Connection[],
  overallQuality?: ConnectionOverallQuality | null,
): OverallSyncState {
  if (!integration?.clientIdMasked) {
    return {
      label: 'Configuração incompleta',
      detail: 'Salve as credenciais do Meu Pluggy para começar a importar dados.',
      tone: 'neutral',
    }
  }

  const noConnections =
    overallQuality?.state === 'UNKNOWN' && overallQuality.reasonCode === 'NO_CONNECTIONS'
  if (overallQuality && !noConnections) {
    return {
      label: qualityStateLabels[overallQuality.state] ?? overallQuality.state,
      detail:
        overallQuality.state === 'UNKNOWN'
          ? qualityReasonMessage(overallQuality.reasonCode)
          : (overallQuality.actionRequiredCount ?? 0) > 0
            ? `${overallQuality.actionRequiredCount} conexão(ões) exigem ação.`
            : 'Qualidade derivada das conexões do usuário.',
      tone: qualityTone(overallQuality.state),
    }
  }

  const actionConnection = connections.find((connection) => requiresUserAction(connection.status))
  if (actionConnection) {
    return {
      label: 'Ação necessária',
      detail: `${actionConnection.displayName ?? actionConnection.institutionName ?? 'Uma conexão'} precisa ser reautorizada ou revisada.`,
      tone: 'attention',
    }
  }

  if (connections.some((connection) => connection.status === 'SYNCING')) {
    return {
      label: 'Sincronizando',
      detail: 'Uma consulta ao provedor está em andamento.',
      tone: 'neutral',
    }
  }

  if (integration.status === 'SYNCING') {
    return {
      label: 'Sincronizando',
      detail: 'A sincronização programada está em andamento.',
      tone: 'neutral',
    }
  }

  if (integration.lastErrorCode && isTransientError(integration.lastErrorCode)) {
    return {
      label: 'Erro temporário no provedor',
      detail:
        'A última tentativa falhou de forma temporária; os dados anteriores continuam disponíveis.',
      tone: 'attention',
    }
  }

  if (integration.lastSuccessfulSyncAt) {
    return {
      label: 'Sincronização local concluída',
      detail: `Última execução local em ${formatDateTime(integration.lastSuccessfulSyncAt)}; isso não confirma atualização da instituição de origem.`,
      tone: 'neutral',
    }
  }

  return {
    label: 'Conectado',
    detail: 'Credenciais válidas. Nenhuma sincronização concluída ainda.',
    tone: 'neutral',
  }
}
