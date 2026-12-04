import { useRef } from 'react'

/**
 * Uma chave por intenção: repetir a mesma decisão depois de resposta perdida recebe o resultado
 * original; mudar o conteúdo gera outra chave.
 */
export function useIntentKey(): (intent: string) => string {
  const keys = useRef(new Map<string, string>())
  return (intent: string) => {
    const existing = keys.current.get(intent)
    if (existing) return existing
    const key = crypto.randomUUID()
    keys.current.set(intent, key)
    return key
  }
}
