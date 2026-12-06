import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  DataFreshnessBadge,
  type DataFreshnessBadgeProps,
  type FreshnessQuality,
} from '@/components/DataFreshnessBadge'
import type { Connection } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

const NOW = new Date('2026-12-05T17:00:00Z') // 14:00 em São Paulo
const HOUR = 60 * 60 * 1000

const COMPLETE: FreshnessQuality = {
  coverageState: 'COMPLETE',
  freshnessState: 'CURRENT',
  connectionCount: 1,
  manualAccountCount: 0,
  actionRequiredCount: 0,
  temporaryErrorCount: 0,
  partialCount: 0,
  unknownCount: 0,
  errorCount: 0,
  importPendingCount: 0,
}

function instant(offsetMs: number): string {
  return new Date(NOW.getTime() - offsetMs).toISOString()
}

function connection(overrides: Partial<Connection> = {}): Connection {
  return {
    id: 'conn-1',
    institutionName: 'Banco Alfa',
    displayName: 'Banco Alfa',
    status: 'SYNCED',
    accountCount: 1,
    quality: {
      state: 'UPDATED',
      reasonCode: 'PROVIDER_SYNC_RECENT',
      action: 'NONE',
      actionRequired: false,
      providerLastUpdatedAt: instant(HOUR),
      coverageState: 'COMPLETE',
    },
    ...overrides,
  }
}

function withUpdatedAt(value: string | null | undefined): Connection {
  return connection({ quality: { ...connection().quality!, providerLastUpdatedAt: value } })
}

function renderBadge(
  props: Partial<DataFreshnessBadgeProps> = {},
  connections: Connection[] = [connection()],
) {
  return renderWithProviders(
    <DataFreshnessBadge
      quality={COMPLETE}
      connections={connections}
      lastSuccessfulSyncAt={instant(HOUR)}
      {...props}
    />,
  )
}

describe('DataFreshnessBadge', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('mostra atualização recente sem legenda técnica', () => {
    renderBadge()
    expect(screen.getByText('Atualizado hoje')).toBeVisible()
    expect(screen.queryByText(/Referência/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Cobertura/)).not.toBeInTheDocument()
  })

  it('trata 36 h exatas como dentro da janela e usa a data civil local', () => {
    renderBadge({ lastSuccessfulSyncAt: instant(36 * HOUR) }, [withUpdatedAt(instant(36 * HOUR))])
    expect(screen.getByText('Atualizado ontem')).toBeVisible()
  })

  it('trata 36 h + 1 ms como atraso e identifica a instituição', () => {
    renderBadge({ lastSuccessfulSyncAt: instant(36 * HOUR + 1) }, [
      withUpdatedAt(instant(36 * HOUR + 1)),
    ])
    expect(screen.getByText('Banco Alfa sem dados há 1 dia')).toBeVisible()
  })

  it('usa a data real quando a atualização válida cai antes de ontem', () => {
    renderBadge({ lastSuccessfulSyncAt: '2026-12-05T02:30:00Z' }, [
      withUpdatedAt('2026-12-05T02:00:00Z'), // 04/12 23:00 em São Paulo
    ])
    expect(screen.getByText('Atualizado ontem')).toBeVisible()
  })

  it('identifica o banco mais atrasado e desempata pelo ID estável', () => {
    const stale = instant(72 * HOUR)
    renderBadge({ lastSuccessfulSyncAt: stale }, [
      connection({
        id: 'conn-b',
        institutionName: 'Banco Beta',
        displayName: 'Banco Beta',
        quality: { ...connection().quality!, providerLastUpdatedAt: stale },
      }),
      connection({
        id: 'conn-a',
        institutionName: 'Banco Alfa',
        displayName: 'Banco Alfa',
        quality: { ...connection().quality!, providerLastUpdatedAt: stale },
      }),
    ])
    expect(screen.getByText('Banco Alfa sem dados há 3 dias')).toBeVisible()
  })

  it('prioriza ação necessária mesmo com outro banco atrasado', () => {
    renderBadge({ lastSuccessfulSyncAt: instant(96 * HOUR) }, [
      connection({
        id: 'conn-stale',
        institutionName: 'Banco Atrasado',
        quality: { ...connection().quality!, providerLastUpdatedAt: instant(96 * HOUR) },
      }),
      connection({
        id: 'conn-action',
        institutionName: 'Banco Beta',
        displayName: 'Banco Beta',
        status: 'AUTHORIZATION_EXPIRED',
        quality: {
          ...connection().quality!,
          state: 'ACTION_REQUIRED',
          actionRequired: true,
          action: 'REAUTHORIZE_MEU_PLUGGY',
        },
      }),
    ])
    expect(screen.getByRole('button', { name: 'Reconectar Banco Beta' })).toBeVisible()
  })

  it('nomeia parcial, pendente, erro, seleção vazia e carregamento', () => {
    const partial = renderBadge({ quality: { ...COMPLETE, coverageState: 'PARTIAL' } })
    expect(screen.getByText('Atualização parcial')).toBeVisible()
    partial.unmount()

    const pending = renderBadge({ quality: { ...COMPLETE, importPendingCount: 1 } })
    expect(screen.getByText('Importação pendente')).toBeVisible()
    pending.unmount()

    const error = renderBadge({ quality: { ...COMPLETE, coverageState: 'ERROR' } })
    expect(screen.getByText('Atualização desconhecida')).toBeVisible()
    error.unmount()

    const empty = renderBadge({ selectionEmpty: true })
    expect(screen.getByText('Nenhuma conta selecionada')).toBeVisible()
    empty.unmount()

    renderBadge({ loading: true })
    expect(screen.getByText('Verificando atualização…')).toBeVisible()
  })

  it('trata ausência de data como desconhecida', () => {
    renderBadge({}, [withUpdatedAt(null)])
    expect(screen.getByText('Atualização desconhecida')).toBeVisible()
  })

  it('trata data inválida como desconhecida', () => {
    renderBadge({}, [withUpdatedAt('data-invalida')])
    expect(screen.getByText('Atualização desconhecida')).toBeVisible()
  })

  it('trata data futura como desconhecida', () => {
    renderBadge({}, [withUpdatedAt(new Date(NOW.getTime() + HOUR).toISOString())])
    expect(screen.getByText('Atualização desconhecida')).toBeVisible()
  })

  it('identifica fonte exclusivamente manual', () => {
    renderBadge(
      {
        lastSuccessfulSyncAt: null,
        quality: {
          ...COMPLETE,
          connectionCount: 0,
          manualAccountCount: 1,
          coverageState: 'NOT_APPLICABLE',
        },
      },
      [],
    )
    expect(screen.getByText('Dados manuais')).toBeVisible()
  })

  it('oferece nova tentativa no erro de leitura', () => {
    const onRetry = vi.fn()
    renderBadge({ error: true, onRetry })
    screen.getByRole('button', { name: 'Atualização indisponível' }).click()
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
