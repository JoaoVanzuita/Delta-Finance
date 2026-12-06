import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  lastAccountStorageKey,
  readLastAccountId,
  readShortcutDisabled,
  rememberLastAccountId,
  resolveLastAccountId,
  shortcutStorageKey,
  writeShortcutDisabled,
} from '@/features/transactions/quick-entry-preferences'

describe('preferências do lançamento rápido', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('primeira utilização não tem conta lembrada', () => {
    expect(readLastAccountId('user-a')).toBeNull()
    expect(resolveLastAccountId('user-a', [])).toBeNull()
  })

  it('grava apenas o UUID da origem no namespace do titular', () => {
    rememberLastAccountId('user-a', '00000000-0000-4000-8000-000000000001')

    expect(readLastAccountId('user-a')).toBe('00000000-0000-4000-8000-000000000001')
    expect(window.localStorage.getItem(lastAccountStorageKey('user-a'))).toBe(
      '00000000-0000-4000-8000-000000000001',
    )
    expect(window.localStorage.getItem(lastAccountStorageKey('user-a'))).not.toContain('Carteira')
  })

  it('isola dois titulares no mesmo navegador', () => {
    rememberLastAccountId('user-a', 'acc-a')
    rememberLastAccountId('user-b', 'acc-b')

    expect(readLastAccountId('user-a')).toBe('acc-a')
    expect(readLastAccountId('user-b')).toBe('acc-b')
    expect(readLastAccountId('user-c')).toBeNull()
  })

  it('revalida a conta entre as contas ativas da sessão', () => {
    rememberLastAccountId('user-a', 'acc-ativa')
    const accounts = [
      { id: 'acc-ativa', status: 'ACTIVE' },
      { id: 'acc-arquivada', status: 'INACTIVE' },
    ]

    expect(resolveLastAccountId('user-a', accounts)).toBe('acc-ativa')

    rememberLastAccountId('user-a', 'acc-arquivada')
    expect(resolveLastAccountId('user-a', accounts)).toBeNull()

    rememberLastAccountId('user-a', 'acc-inexistente')
    expect(resolveLastAccountId('user-a', accounts)).toBeNull()
  })

  it('sem sessão não lê nem grava preferência de conta', () => {
    rememberLastAccountId(null, 'acc-1')
    rememberLastAccountId(undefined, 'acc-1')

    expect(Object.keys(window.localStorage)).toHaveLength(0)
    expect(readLastAccountId(null)).toBeNull()
  })

  it('armazenamento bloqueado não interrompe a seleção manual', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })

    expect(() => rememberLastAccountId('user-a', 'acc-1')).not.toThrow()
    expect(readLastAccountId('user-a')).toBeNull()
    expect(resolveLastAccountId('user-a', [])).toBeNull()
  })

  it('mantém a desativação do atalho N por titular', () => {
    expect(readShortcutDisabled('user-a')).toBe(false)

    writeShortcutDisabled('user-a', true)
    expect(readShortcutDisabled('user-a')).toBe(true)
    expect(window.localStorage.getItem(shortcutStorageKey('user-a'))).toBe('true')
    expect(readShortcutDisabled('user-b')).toBe(false)

    writeShortcutDisabled('user-a', false)
    expect(readShortcutDisabled('user-a')).toBe(false)
  })
})
