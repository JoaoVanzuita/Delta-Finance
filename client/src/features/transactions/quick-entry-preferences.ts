/**
 * Preferências locais do lançamento rápido.
 *
 * Regras:
 * - namespace pelo ID da sessão; nenhuma chave global de conta;
 * - grava somente o UUID da conta de origem, nunca nome, saldo ou token;
 * - armazenamento bloqueado ou valor inválido apenas pede seleção manual;
 * - a desativação do atalho N é uma preferência booleana por titular.
 */

const PREFIX = 'delta.quick-entry'
const LAST_ACCOUNT_SUFFIX = 'last-account'
const SHORTCUT_SUFFIX = 'shortcut-disabled'

export const QUICK_ENTRY_SHORTCUT_EVENT = 'delta:quick-entry-shortcut'

function key(userId: string, suffix: string): string {
  return `${PREFIX}.${suffix}.${userId}`
}

function storage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function lastAccountStorageKey(userId: string): string {
  return key(userId, LAST_ACCOUNT_SUFFIX)
}

export function shortcutStorageKey(userId: string): string {
  return key(userId, SHORTCUT_SUFFIX)
}

export function readLastAccountId(userId: string | null | undefined): string | null {
  if (!userId) return null
  try {
    const value = storage()?.getItem(lastAccountStorageKey(userId))
    return value && value.trim() ? value.trim() : null
  } catch {
    return null
  }
}

/** Grava apenas após confirmação (201 ou replay) do servidor. */
export function rememberLastAccountId(
  userId: string | null | undefined,
  accountId: string | null | undefined,
): void {
  if (!userId || !accountId) return
  try {
    storage()?.setItem(lastAccountStorageKey(userId), accountId)
  } catch {
    // Sem persistência: a seleção manual continua funcionando.
  }
}

/**
 * Aplica a preferência somente se a conta ainda estiver ativa entre as contas
 * do titular autenticado. Caso contrário, devolve `null`.
 */
export function resolveLastAccountId(
  userId: string | null | undefined,
  accounts: ReadonlyArray<{ readonly id: string; readonly status?: string }>,
): string | null {
  const stored = readLastAccountId(userId)
  if (!stored) return null
  return accounts.some((account) => account.id === stored && account.status === 'ACTIVE')
    ? stored
    : null
}

export function readShortcutDisabled(userId: string | null | undefined): boolean {
  if (!userId) return false
  try {
    return storage()?.getItem(shortcutStorageKey(userId)) === 'true'
  } catch {
    return false
  }
}

export function writeShortcutDisabled(userId: string | null | undefined, disabled: boolean): void {
  if (!userId) return
  try {
    storage()?.setItem(shortcutStorageKey(userId), disabled ? 'true' : 'false')
  } catch {
    // Sem persistência: o atalho segue o padrão habilitado.
  }
  notifyShortcutPreferenceChanged()
}

export function notifyShortcutPreferenceChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(QUICK_ENTRY_SHORTCUT_EVENT))
  }
}

/** Assinatura para `useSyncExternalStore` da preferência do atalho. */
export function subscribeToShortcutPreference(onChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => undefined
  }
  window.addEventListener(QUICK_ENTRY_SHORTCUT_EVENT, onChange)
  return () => window.removeEventListener(QUICK_ENTRY_SHORTCUT_EVENT, onChange)
}
