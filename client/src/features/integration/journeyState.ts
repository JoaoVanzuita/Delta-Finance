import type { Connection, ConnectionQualitySummary, Integration } from '@/lib/api/finance'

/**
 * Estado canônico da jornada de instituições conectadas (FR-053).
 *
 * É uma projeção pura: não cria enum persistido nem máquina de estados paralela.
 * A precedência é conservadora e usa apenas fatos já expostos pela API
 * (`Integration`, `Connection`, resumo de qualidade e código de erro).
 */
export type JourneyStateKey =
  | 'CONFIGURATION_INCOMPLETE'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_CODE'
  | 'CONNECTOR_LIMIT_REACHED'
  | 'ACTION_REQUIRED'
  | 'IMPORT_PENDING'
  | 'PARTIAL'
  | 'READY'
  | 'TEMPORARY_ERROR'
  | 'UNKNOWN'
  | 'NO_DATA'

export type JourneyTone = 'positive' | 'attention' | 'neutral'

export interface JourneyState {
  readonly key: JourneyStateKey
  /** Rótulo canônico da FR-053. */
  readonly label: string
  /** Explicação em linguagem simples, sem jargão de endpoint. */
  readonly detail: string
  readonly tone: JourneyTone
  /** Um único próximo passo, ou nulo quando não há ação pendente. */
  readonly action: string | null
}

export interface JourneyInput {
  readonly credentialsConfigured?: boolean
  readonly integrationStatus?: Integration['status'] | null
  readonly connectionStatus?: Connection['status'] | null
  readonly quality?: Pick<ConnectionQualitySummary, 'state' | 'coverageState'> | null
  readonly errorCode?: string | null
}

const CONFIGURATION_INCOMPLETE: JourneyState = {
  key: 'CONFIGURATION_INCOMPLETE',
  label: 'Configuração incompleta',
  detail: 'Salve as credenciais do Meu Pluggy para começar a conectar instituições.',
  tone: 'neutral',
  action: 'Configurar credenciais',
}

const INVALID_CREDENTIALS: JourneyState = {
  key: 'INVALID_CREDENTIALS',
  label: 'Credenciais inválidas',
  detail:
    'O Meu Pluggy recusou o Client ID ou o Client Secret. As credenciais anteriores continuam salvas.',
  tone: 'attention',
  action: 'Revisar credenciais',
}

const INVALID_CODE: JourneyState = {
  key: 'INVALID_CODE',
  label: 'Código inválido',
  detail:
    'O código da conexão não foi aceito. Copie o código da autorização no Meu Pluggy, não o ID da conta.',
  tone: 'attention',
  action: 'Corrigir o código',
}

const CONNECTOR_LIMIT_REACHED: JourneyState = {
  key: 'CONNECTOR_LIMIT_REACHED',
  label: 'Limite do conector atingido',
  detail:
    'O limite da modalidade Meu Pluggy foi atingido. Ele não é um limite de contas ou cartões.',
  tone: 'attention',
  action: 'Administrar conexões',
}

const ACTION_REQUIRED: JourneyState = {
  key: 'ACTION_REQUIRED',
  label: 'Ação necessária',
  detail:
    'A instituição precisa autorizar novamente a leitura. Reautorize no Meu Pluggy e atualize o código da conexão.',
  tone: 'attention',
  action: 'Atualizar autorização',
}

const IMPORT_PENDING: JourneyState = {
  key: 'IMPORT_PENDING',
  label: 'Importação inicial em andamento',
  detail:
    'A conexão foi criada. A importação continua em segundo plano e o resultado aparece ao concluir; você pode navegar.',
  tone: 'neutral',
  action: 'Acompanhar',
}

const PARTIAL: JourneyState = {
  key: 'PARTIAL',
  label: 'Importação parcial',
  detail:
    'Parte dos produtos foi importada. Cobertura parcial não significa ausência de dados; veja a cobertura por produto.',
  tone: 'attention',
  action: 'Ver qualidade e cobertura',
}

const READY: JourneyState = {
  key: 'READY',
  label: 'Conexão pronta',
  detail:
    'A conexão está utilizável e sem ação pendente. Frescor no provedor e importação local continuam dimensões separadas.',
  tone: 'positive',
  action: null,
}

const TEMPORARY_ERROR: JourneyState = {
  key: 'TEMPORARY_ERROR',
  label: 'Erro temporário',
  detail:
    'O provedor não respondeu ou limitou requisições. Os dados anteriores continuam disponíveis e a nova tentativa é automática.',
  tone: 'attention',
  action: 'Aguardar nova tentativa',
}

const UNKNOWN: JourneyState = {
  key: 'UNKNOWN',
  label: 'Dados não informados',
  detail:
    'Ainda não há evidência suficiente de sincronização e cobertura. Isso não significa zero nem ausência de produtos.',
  tone: 'neutral',
  action: 'Consultar detalhes',
}

const NO_DATA: JourneyState = {
  key: 'NO_DATA',
  label: 'Sem dados encontrados',
  detail:
    'O provedor não retornou dados até agora. Isso não prova que a instituição não tenha produtos; verifique a cobertura.',
  tone: 'neutral',
  action: 'Verificar cobertura',
}

const CREDENTIAL_ERROR_CODES = new Set(['CREDENTIAL_FAILURE', 'PROVIDER_AUTH_FAILED'])
const ACTION_STATUSES = new Set([
  'ACTION_REQUIRED',
  'AUTHORIZATION_EXPIRED',
  'CREDENTIAL_FAILURE',
  'ITEM_UNAVAILABLE',
  'INCOMPLETE',
])
const TRANSIENT_CODES = new Set([
  'RATE_LIMITED',
  'TIMEOUT',
  'PROVIDER_UNAVAILABLE',
  'TEMPORARY_ERROR',
])

function result(state: JourneyState): JourneyState {
  return state
}

/**
 * Deriva o estado canônico na ordem: configuração/credenciais → código/limite →
 * ação necessária → importação pendente → parcial → erro temporário → sem dados
 * → desconhecido → pronta.
 */
export function journeyState(input: JourneyInput): JourneyState {
  const errorCode = input.errorCode ?? null
  const qualityState = input.quality?.state ?? null

  if (input.credentialsConfigured === false || input.integrationStatus === 'INCOMPLETE') {
    return result(CONFIGURATION_INCOMPLETE)
  }

  if (
    input.connectionStatus === 'CREDENTIAL_FAILURE' ||
    CREDENTIAL_ERROR_CODES.has(errorCode ?? '')
  ) {
    return result(INVALID_CREDENTIALS)
  }

  if (errorCode === 'VALIDATION_FAILED' || errorCode === 'ITEM_INVALID') {
    return result(INVALID_CODE)
  }

  if (errorCode === 'CONNECTION_LIMIT_REACHED') {
    return result(CONNECTOR_LIMIT_REACHED)
  }

  if (
    (input.connectionStatus && ACTION_STATUSES.has(input.connectionStatus)) ||
    qualityState === 'ACTION_REQUIRED'
  ) {
    return result(ACTION_REQUIRED)
  }

  if (qualityState === 'IMPORT_PENDING') {
    return result(IMPORT_PENDING)
  }

  if (qualityState === 'PARTIAL') {
    return result(PARTIAL)
  }

  if (qualityState === 'TEMPORARY_ERROR' || (errorCode && TRANSIENT_CODES.has(errorCode))) {
    return result(TEMPORARY_ERROR)
  }

  if (qualityState === 'NO_DATA') {
    return result(NO_DATA)
  }

  if (
    qualityState === 'UNKNOWN' ||
    qualityState === null ||
    input.connectionStatus === undefined ||
    input.connectionStatus === null
  ) {
    return result(UNKNOWN)
  }

  return result(READY)
}

/**
 * Intervalo de refetch do resumo de resultado: curto apenas enquanto a
 * importação está pendente; terminal não faz polling contínuo (plan: polling).
 */
export function resultRefetchInterval(key: JourneyStateKey): number | false {
  return key === 'IMPORT_PENDING' ? 5000 : false
}

/** Conveniência: estado canônico de uma conexão já carregada. */
export function connectionJourneyState(
  connection: Connection,
  credentialsConfigured = true,
): JourneyState {
  return journeyState({
    credentialsConfigured,
    connectionStatus: connection.status,
    quality: connection.quality ?? null,
    errorCode: connection.lastErrorCode ?? null,
  })
}

/** Conveniência: estado da configuração de credenciais. */
export function integrationJourneyState(integration: Integration | undefined): JourneyState {
  return journeyState({
    credentialsConfigured: Boolean(integration?.clientIdMasked),
    integrationStatus: integration?.status ?? null,
  })
}
