import type { ComponentProps } from 'react'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { Connection } from '@/lib/api/finance'
import { InstitutionConnectionCard } from '@/features/integration/components/InstitutionConnectionCard'
import { expectNoA11yViolations } from '@/test/axe'

const CONNECTION: Connection = {
  id: 'conn-1',
  itemIdMasked: 'item…0001',
  institutionName: 'Banco Alfa',
  displayName: 'Banco principal',
  nameCustomized: true,
  status: 'SYNCED',
  lastSyncAt: '2026-10-23T12:00:00Z',
  accountCount: 4,
  reservedBalanceTreatment: 'UNKNOWN',
  quality: {
    state: 'IMPORT_PENDING',
    reasonCode: 'IMPORT_PENDING',
    action: 'WAIT_IMPORT',
    actionRequired: false,
    providerLastUpdatedAt: '2026-10-23T11:00:00Z',
    metadataCheckedAt: '2026-10-23T12:00:00Z',
    lastImportCompletedAt: null,
    nextAutoSyncAt: null,
    coverageState: 'UNKNOWN',
  },
}

function renderCard(overrides: Partial<ComponentProps<typeof InstitutionConnectionCard>> = {}) {
  const props = {
    connection: CONNECTION,
    configured: true,
    onSync: vi.fn(),
    onOpenQuality: vi.fn(),
    onUpdateAuthorization: vi.fn(async () => ({})),
    onRemove: vi.fn(),
    onRename: vi.fn(async () => ({})),
    onResetName: vi.fn(async () => ({})),
    onTreatment: vi.fn(),
    ...overrides,
  }
  return { props, ...render(<InstitutionConnectionCard {...props} />) }
}

describe('InstitutionConnectionCard', () => {
  it('mostra nome, código mascarado, estado e contagem agregada rotulada', () => {
    renderCard()

    expect(screen.getByText('Banco principal')).toBeInTheDocument()
    expect(screen.getByText('Instituição no Pluggy: Banco Alfa')).toBeInTheDocument()
    expect(screen.getByText('Importação inicial em andamento')).toBeInTheDocument()
    expect(screen.getByText('Contas e cartões importados')).toBeInTheDocument()
    expect(screen.getByText('em andamento')).toBeInTheDocument()
    expect(screen.getByText(/item…0001/)).toBeInTheDocument()
  })

  it('valida o novo código antes de substituir a autorização', async () => {
    const onUpdateAuthorization = vi.fn(async () => ({}))
    const user = userEvent.setup()
    renderCard({ onUpdateAuthorization })

    await user.click(screen.getByRole('button', { name: 'Atualizar autorização' }))
    await user.type(screen.getByLabelText('Código da conexão (Item ID)'), 'novo-codigo')
    await user.click(screen.getByRole('button', { name: 'Validar e reconciliar' }))

    expect(onUpdateAuthorization).toHaveBeenCalledWith('novo-codigo')
  })

  it('mantém a autorização anterior quando o novo código falha', async () => {
    const onUpdateAuthorization = vi.fn(async () => {
      throw new Error('inválido')
    })
    const user = userEvent.setup()
    renderCard({ onUpdateAuthorization })

    await user.click(screen.getByRole('button', { name: 'Atualizar autorização' }))
    await user.type(screen.getByLabelText('Código da conexão (Item ID)'), 'codigo-invalido')
    await user.click(screen.getByRole('button', { name: 'Validar e reconciliar' }))

    expect(await screen.findByText(/A autorização anterior foi mantida/)).toBeInTheDocument()
    expect(screen.getByText('Banco principal')).toBeInTheDocument()
  })

  it('renomeia localmente sem alterar o nome original', async () => {
    const onRename = vi.fn(async () => ({}))
    const user = userEvent.setup()
    renderCard({ onRename })

    await user.click(screen.getByRole('button', { name: 'Renomear' }))
    const input = screen.getByLabelText('Nome de exibição')
    await user.clear(input)
    await user.type(input, 'Nome novo')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(onRename).toHaveBeenCalledWith('Nome novo')
    expect(await screen.findByText('Nome de exibição atualizado.')).toBeInTheDocument()
    expect(screen.getByText('Instituição no Pluggy: Banco Alfa')).toBeInTheDocument()
  })

  it('oferece ação única para o estado de importação pendente', async () => {
    const onSync = vi.fn()
    const user = userEvent.setup()
    renderCard({ onSync, onAction: (kind) => (kind === 'check-data' ? onSync() : undefined) })

    await user.click(screen.getByRole('button', { name: 'Acompanhar' }))
    expect(onSync).toHaveBeenCalled()
  })

  it('não mostra zero artificial enquanto a importação está pendente', () => {
    renderCard()
    expect(screen.getByText('em andamento')).toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })

  it('mantém “Conexão indisponível” visível em conexão desativada', () => {
    const unavailable: Connection = {
      ...CONNECTION,
      status: 'ITEM_UNAVAILABLE',
      accountCount: 1,
      quality: {
        ...CONNECTION.quality!,
        state: 'ACTION_REQUIRED',
        action: 'UPDATE_ITEM_ID',
        actionRequired: true,
      },
    }
    renderCard({ connection: unavailable })
    expect(screen.getByText('Conexão indisponível')).toBeInTheDocument()
  })

  it('mostra a última tentativa de importação com estado ou “não informado”', () => {
    const withAttempt: Connection = {
      ...CONNECTION,
      quality: {
        ...CONNECTION.quality!,
        lastImportAttemptAt: '2026-11-23T10:02:00Z',
        lastImportAttemptStatus: 'FAILED',
      },
    }
    const { unmount } = renderCard({ connection: withAttempt })
    expect(screen.getByText('Última tentativa')).toBeInTheDocument()
    expect(screen.getByText(/Falha/)).toBeInTheDocument()
    unmount()

    const withoutAttempt: Connection = {
      ...CONNECTION,
      quality: { ...CONNECTION.quality!, lastImportAttemptAt: null },
    }
    renderCard({ connection: withoutAttempt })
    expect(screen.getAllByText('não informado').length).toBeGreaterThan(0)
  })

  it('não tem violações de acessibilidade', async () => {
    const { container } = renderCard()
    await expectNoA11yViolations(container)
  })

  it('não repete frases explicativas sobre consulta, dados compartilhados e novo código', async () => {
    const partial: Connection = {
      ...CONNECTION,
      quality: { ...CONNECTION.quality!, state: 'PARTIAL', coverageState: 'ERROR' },
    }
    const user = userEvent.setup()
    renderCard({ connection: partial })
    await user.click(screen.getByRole('button', { name: 'Atualizar autorização' }))

    expect(screen.queryByText(/Consulta e importa o que a instituição/)).not.toBeInTheDocument()
    expect(screen.queryByText(/últimos dados compartilhados conhecidos/)).not.toBeInTheDocument()
    expect(screen.queryByText(/também chamado de Item ID/)).not.toBeInTheDocument()
  })
})
