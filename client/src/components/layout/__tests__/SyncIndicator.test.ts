import { describe, expect, it } from 'vitest'

import { readSync } from '@/components/layout/SyncIndicator'
import type { SyncStatus } from '@/lib/api/finance'

const NOW = Date.parse('2026-12-09T12:00:00Z')

function status(partial: Partial<SyncStatus>): SyncStatus {
  return partial as SyncStatus
}

describe('readSync', () => {
  it('não mostra o selo sem conexão bancária', () => {
    expect(readSync(undefined, NOW)).toBeNull()
    expect(readSync(status({ connections: [] }), NOW)).toBeNull()
  })

  it('mostra o tempo desde a última sincronização', () => {
    const connections = [{ lastSyncAt: '2026-12-09T10:00:00Z' }] as SyncStatus['connections']
    expect(readSync(status({ connections }), NOW)).toMatchObject({
      status: 'fresh',
      label: 'há 2 h',
    })
  })

  it('marca atenção, defasagem e atualização em andamento', () => {
    const connections = [{ lastSyncAt: '2026-12-09T10:00:00Z' }] as SyncStatus['connections']
    const quality = (state: string) => ({ state }) as NonNullable<SyncStatus['overallQuality']>
    expect(
      readSync(status({ connections, overallQuality: quality('ACTION_REQUIRED') }), NOW),
    ).toMatchObject({ status: 'error' })
    expect(
      readSync(status({ connections, overallQuality: quality('POSSIBLY_OUTDATED') }), NOW),
    ).toMatchObject({ status: 'stale' })
    expect(readSync(status({ connections, pendingJobs: 1 }), NOW)).toMatchObject({
      status: 'syncing',
    })
  })
})
