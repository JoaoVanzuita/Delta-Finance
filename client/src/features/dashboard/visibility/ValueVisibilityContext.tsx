import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import {
  formatCompactCurrency,
  formatMoney as formatMoneyValue,
  type MoneyFormatOptions,
} from '@/lib/format'
import { useSession } from '@/features/auth/hooks/useSession'
import { namespaceForUser, readActiveNamespace } from '@/lib/theme/preferences'

/** Máscara visível usada em todos os montantes quando a ocultação está ativa. */
export const MASKED_MONEY = 'R$ ••••'
/** Nome acessível que substitui qualquer montante oculto. */
export const HIDDEN_VALUE_LABEL = 'Valor oculto'

const STORAGE_PREFIX = 'delta.dashboard.visibility'

export interface ValueVisibilityContextValue {
  /** Namespace do usuário usada para persistir a preferência. */
  readonly namespace: string
  readonly hidden: boolean
  readonly toggle: () => void
  readonly formatMoney: (
    value: string | null | undefined,
    currency?: string,
    options?: MoneyFormatOptions,
  ) => string
  readonly formatCompact: (value: number) => string
  /** Nome acessível de um montante; nunca contém o valor quando oculto. */
  readonly accessibleValue: (visibleText: string) => string
}

export const ValueVisibilityContext = createContext<ValueVisibilityContextValue | null>(null)

function storageKey(namespace: string): string {
  return `${STORAGE_PREFIX}.${namespace}`
}

function readHidden(namespace: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(storageKey(namespace)) === 'true'
  } catch {
    return false
  }
}

function writeHidden(namespace: string, hidden: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(storageKey(namespace), String(hidden))
  } catch {
    // localStorage indisponível: a preferência vale apenas para esta sessão de tela.
  }
}

interface ValueVisibilityProviderProps {
  readonly children: ReactNode
  /** Namespace explícito (testes). Por padrão usa o usuário ativo do navegador. */
  readonly namespace?: string
}

/**
 * Estado de ocultação de valores do Dashboard.
 *
 * Persiste apenas o booleano, namespaced por usuário ativo. Nenhum valor financeiro, filtro ou
 * token é gravado; alternar não dispara consultas nem altera a URL.
 */
export function ValueVisibilityProvider({ children, namespace }: ValueVisibilityProviderProps) {
  if (namespace) {
    return (
      <NamespacedVisibilityProvider namespace={namespace}>{children}</NamespacedVisibilityProvider>
    )
  }
  return <SessionVisibilityProvider>{children}</SessionVisibilityProvider>
}

/** Deriva o namespace do usuário autenticado, como o tema, e remonta ao trocar de sessão. */
function SessionVisibilityProvider({ children }: { readonly children: ReactNode }) {
  const { data: user, isPending } = useSession()
  const namespace = isPending ? readActiveNamespace() : namespaceForUser(user?.id)
  return (
    <NamespacedVisibilityProvider key={namespace} namespace={namespace}>
      {children}
    </NamespacedVisibilityProvider>
  )
}

function NamespacedVisibilityProvider({
  children,
  namespace,
}: {
  readonly children: ReactNode
  readonly namespace: string
}) {
  const [hidden, setHidden] = useState(() => readHidden(namespace))

  const toggle = useCallback(() => {
    setHidden((current) => {
      const next = !current
      writeHidden(namespace, next)
      return next
    })
  }, [namespace])

  const value = useMemo<ValueVisibilityContextValue>(
    () => ({
      namespace,
      hidden,
      toggle,
      formatMoney: (amount, currency = 'BRL', options) =>
        hidden ? MASKED_MONEY : formatMoneyValue(amount, currency, options),
      formatCompact: (compact) => (hidden ? MASKED_MONEY : formatCompactCurrency(compact)),
      accessibleValue: (visibleText) => (hidden ? HIDDEN_VALUE_LABEL : visibleText),
    }),
    [hidden, namespace, toggle],
  )

  return <ValueVisibilityContext.Provider value={value}>{children}</ValueVisibilityContext.Provider>
}

const VISIBLE_FALLBACK: ValueVisibilityContextValue = {
  namespace: 'guest',
  hidden: false,
  toggle: () => undefined,
  formatMoney: (amount, currency = 'BRL', options) => formatMoneyValue(amount, currency, options),
  formatCompact: (compact) => formatCompactCurrency(compact),
  accessibleValue: (visibleText) => visibleText,
}

/** Contexto tolerante para componentes reutilizados fora do Dashboard. */
export function useValueVisibility(): ValueVisibilityContextValue {
  return useContext(ValueVisibilityContext) ?? VISIBLE_FALLBACK
}
