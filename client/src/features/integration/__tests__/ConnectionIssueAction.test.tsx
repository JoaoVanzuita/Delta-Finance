import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { Connection } from '@/lib/api/finance'
import {
  ConnectionIssueAction,
  type ConnectionIssueKind,
} from '@/features/integration/components/ConnectionIssueAction'
import { expectNoA11yViolations } from '@/test/axe'

const BASE: Connection = {
  id: 'conn-1',
  itemIdMasked: 'item…0001',
  institutionName: 'Banco Alfa',
  displayName: 'Banco Alfa',
  nameCustomized: false,
  status: 'SYNCED',
  accountCount: 1,
  quality: {
    state: 'UPDATED',
    reasonCode: 'PROVIDER_SYNC_RECENT',
    action: 'NONE',
    actionRequired: false,
    nextAutoSyncAt: null,
    coverageState: 'COMPLETE',
  },
}

function renderWithQuality(
  state: NonNullable<Connection['quality']>['state'],
  status: Connection['status'] = 'SYNCED',
  onAction?: (kind: ConnectionIssueKind) => void,
) {
  const connection: Connection = {
    ...BASE,
    status,
    quality: { ...BASE.quality!, state },
  }
  return render(<ConnectionIssueAction connection={connection} onAction={onAction} />)
}

describe('ConnectionIssueAction', () => {
  it('não renderiza nada para conexão pronta', () => {
    const { container } = renderWithQuality('UPDATED')
    expect(container).toBeEmptyDOMElement()
  })

  it('mapeia ação necessária para reautorização', () => {
    renderWithQuality('ACTION_REQUIRED', 'AUTHORIZATION_EXPIRED')
    expect(screen.getByText(/Reautorize a instituição no Meu Pluggy/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Atualizar autorização' })).toBeInTheDocument()
  })

  it('mapeia credencial recusada para revisão de credenciais', async () => {
    const onAction = vi.fn()
    renderWithQuality('ACTION_REQUIRED', 'CREDENTIAL_FAILURE', onAction)

    await userEvent.click(screen.getByRole('button', { name: 'Revisar credenciais' }))
    expect(onAction).toHaveBeenCalledWith('review-credentials')
  })

  it('mapeia importação parcial para cobertura', async () => {
    const onAction = vi.fn()
    renderWithQuality('PARTIAL', 'SYNCED', onAction)

    await userEvent.click(screen.getByRole('button', { name: 'Ver qualidade e cobertura' }))
    expect(onAction).toHaveBeenCalledWith('check-coverage')
  })

  it('mapeia erro temporário para aguardar nova tentativa', async () => {
    const onAction = vi.fn()
    renderWithQuality('TEMPORARY_ERROR', 'SYNCED', onAction)

    await userEvent.click(screen.getByRole('button', { name: 'Aguardar nova tentativa' }))
    expect(onAction).toHaveBeenCalledWith('wait')
  })

  it('não tem violações de acessibilidade', async () => {
    const { container } = renderWithQuality('IMPORT_PENDING', 'ACTIVE')
    await expectNoA11yViolations(container)
  })
})
