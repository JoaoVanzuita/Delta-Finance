import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { DashboardSummary } from '@/features/dashboard/api'
import { DashboardFreshnessBadge } from '@/features/dashboard/components/DashboardFreshnessBadge'
import type { Connection, SyncStatus } from '@/lib/api/finance'
import { renderWithProviders } from '@/test/render'

const baseQuality = {
  coverageState: 'COMPLETE',
  coverageReason: null,
  connectionCount: 1,
  completeCount: 1,
  partialCount: 0,
  unknownCount: 0,
  errorCount: 0,
  actionRequiredCount: 0,
  temporaryErrorCount: 0,
  manualAccountCount: 0,
  freshnessState: 'CURRENT',
  freshnessReason: null,
}

function summary(overrides: Record<string, unknown> = {}): DashboardSummary {
  return {
    lastSuccessfulSyncAt: new Date().toISOString(),
    balanceQuality: baseQuality,
    ...overrides,
  } as unknown as DashboardSummary
}

const freshConnection: Connection = {
  id: 'conn-1',
  institutionName: 'Banco Alfa',
  status: 'SYNCED',
  lastSyncAt: new Date().toISOString(),
  accountCount: 1,
}

const syncStatus = (connections: Connection[]): SyncStatus =>
  ({ integrations: [], connections, pendingJobs: 0 }) as unknown as SyncStatus

function renderBadge(overrides: Record<string, unknown> = {}, connections = [freshConnection]) {
  return renderWithProviders(
    <DashboardFreshnessBadge summary={summary(overrides)} syncStatus={syncStatus(connections)} />,
  )
}

describe('DashboardFreshnessBadge', () => {
  it('mostra atualização recente sem legenda técnica', () => {
    renderBadge()
    expect(screen.getByText('Atualizado hoje')).toBeVisible()
    expect(screen.queryByText(/Referência/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Cobertura/)).not.toBeInTheDocument()
  })

  it('identifica conexão atrasada com nome e dias', () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString()
    renderBadge({ lastSuccessfulSyncAt: threeDaysAgo }, [
      { ...freshConnection, lastSyncAt: threeDaysAgo },
    ])
    expect(screen.getByText(/Banco Alfa sem dados há 3 dias/)).toBeVisible()
  })

  it('prioriza ação necessária e identifica a conexão', () => {
    renderBadge({}, [
      freshConnection,
      {
        ...freshConnection,
        id: 'conn-2',
        institutionName: 'Banco Beta',
        status: 'AUTHORIZATION_EXPIRED',
        lastErrorCode: 'CONSENT_EXPIRED',
      },
    ])
    expect(screen.getByRole('button', { name: 'Reconectar Banco Beta' })).toBeVisible()
  })

  it('identifica fonte exclusivamente manual', () => {
    renderBadge(
      {
        lastSuccessfulSyncAt: null,
        balanceQuality: {
          ...baseQuality,
          connectionCount: 0,
          completeCount: 0,
          manualAccountCount: 1,
          coverageState: 'NOT_APPLICABLE',
        },
      },
      [],
    )
    expect(screen.getByText('Dados manuais')).toBeVisible()
  })
})
