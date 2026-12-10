/**
 * Preferências locais do lançamento rápido.
 *
 * Regras:
 * - namespace pelo ID da sessão; nenhuma chave global de conta;
 * - grava somente o UUID da conta de origem, nunca nome, saldo ou token;
 * - armazenamento bloqueado ou valor inválido apenas pede seleção manual;
 */

const PREFIX = 'delta.quick-entry'
const LAST_ACCOUNT_SUFFIX = 'last-account'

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
