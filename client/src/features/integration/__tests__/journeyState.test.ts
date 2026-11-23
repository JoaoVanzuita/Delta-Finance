import { describe, expect, it } from 'vitest'

import {
  journeyState,
  resultRefetchInterval,
  type JourneyInput,
} from '@/features/integration/journeyState'

const CASES: ReadonlyArray<{ name: string; input: JourneyInput; label: string }> = [
  {
    name: 'configuração incompleta',
    input: { credentialsConfigured: false },
    label: 'Configuração incompleta',
  },
  {
    name: 'integração incompleta',
    input: { credentialsConfigured: true, integrationStatus: 'INCOMPLETE' },
    label: 'Configuração incompleta',
  },
  {
    name: 'credenciais inválidas por status',
    input: { credentialsConfigured: true, connectionStatus: 'CREDENTIAL_FAILURE' },
    label: 'Credenciais inválidas',
  },
  {
    name: 'credenciais inválidas por código',
    input: { credentialsConfigured: true, errorCode: 'PROVIDER_AUTH_FAILED' },
    label: 'Credenciais inválidas',
  },
  {
    name: 'código inválido',
    input: { credentialsConfigured: true, errorCode: 'VALIDATION_FAILED' },
    label: 'Código inválido',
  },
  {
    name: 'limite do conector',
    input: { credentialsConfigured: true, errorCode: 'CONNECTION_LIMIT_REACHED' },
    label: 'Limite do conector atingido',
  },
  {
    name: 'ação necessária por status',
    input: { credentialsConfigured: true, connectionStatus: 'AUTHORIZATION_EXPIRED' },
    label: 'Ação necessária',
  },
  {
    name: 'ação necessária por qualidade',
    input: {
      credentialsConfigured: true,
      connectionStatus: 'SYNCED',
      quality: { state: 'ACTION_REQUIRED' },
    },
    label: 'Ação necessária',
  },
  {
    name: 'importação pendente',
    input: {
      credentialsConfigured: true,
      connectionStatus: 'ACTIVE',
      quality: { state: 'IMPORT_PENDING' },
    },
    label: 'Importação inicial em andamento',
  },
  {
    name: 'importação parcial',
    input: {
      credentialsConfigured: true,
      connectionStatus: 'SYNCED',
      quality: { state: 'PARTIAL' },
    },
    label: 'Importação parcial',
  },
  {
    name: 'erro temporário',
    input: {
      credentialsConfigured: true,
      connectionStatus: 'SYNCED',
      quality: { state: 'TEMPORARY_ERROR' },
    },
    label: 'Erro temporário',
  },
  {
    name: 'sem dados',
    input: {
      credentialsConfigured: true,
      connectionStatus: 'SYNCED',
      quality: { state: 'NO_DATA' },
    },
    label: 'Sem dados encontrados',
  },
  {
    name: 'desconhecido',
    input: {
      credentialsConfigured: true,
      connectionStatus: 'SYNCED',
      quality: { state: 'UNKNOWN' },
    },
    label: 'Dados não informados',
  },
  {
    name: 'pronta',
    input: {
      credentialsConfigured: true,
      connectionStatus: 'SYNCED',
      quality: { state: 'UPDATED' },
    },
    label: 'Conexão pronta',
  },
]

describe('journeyState', () => {
  it.each(CASES)('mapeia $name para o rótulo canônico', ({ input, label }) => {
    expect(journeyState(input).label).toBe(label)
  })

  it('respeita a precedência: configuração antes de código e limite', () => {
    expect(
      journeyState({
        credentialsConfigured: false,
        errorCode: 'CONNECTION_LIMIT_REACHED',
      }).key,
    ).toBe('CONFIGURATION_INCOMPLETE')
  })

  it('respeita a precedência: ação necessária antes de importação pendente', () => {
    expect(
      journeyState({
        credentialsConfigured: true,
        connectionStatus: 'ACTION_REQUIRED',
        quality: { state: 'IMPORT_PENDING' },
      }).key,
    ).toBe('ACTION_REQUIRED')
  })

  it('pronta não significa dados atualizados: mantém tom positivo e sem ação', () => {
    const state = journeyState({
      credentialsConfigured: true,
      connectionStatus: 'SYNCED',
      quality: { state: 'UPDATED' },
    })
    expect(state.tone).toBe('positive')
    expect(state.action).toBeNull()
    expect(state.detail).toContain('dimensões separadas')
  })

  it('oferece um único próximo passo por estado', () => {
    for (const { input } of CASES) {
      const state = journeyState(input)
      expect(typeof state.action === 'string' || state.action === null).toBe(true)
    }
  })

  it('faz polling apenas enquanto a importação está pendente', () => {
    expect(resultRefetchInterval('IMPORT_PENDING')).toBe(5000)
    expect(resultRefetchInterval('READY')).toBe(false)
    expect(resultRefetchInterval('PARTIAL')).toBe(false)
    expect(resultRefetchInterval('TEMPORARY_ERROR')).toBe(false)
  })
})
