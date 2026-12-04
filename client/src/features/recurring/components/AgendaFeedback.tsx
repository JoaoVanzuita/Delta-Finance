import { ApiError } from '@/lib/api/problem'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

export interface AgendaFeedbackProps {
  readonly loading?: boolean
  readonly error?: unknown
  readonly updateFailed?: boolean
  readonly onRetry?: () => void
}

/** Distingue consulta local, sessão e atualização bancária; no máximo um aviso por vez. */
export function AgendaFeedback({ loading, error, updateFailed, onRetry }: AgendaFeedbackProps) {
  if (error) {
    const expired = error instanceof ApiError && error.status === 401
    return (
      <Alert variant="danger">
        <p>
          {expired
            ? 'Sua sessão expirou. Entre novamente.'
            : 'As previsões não carregaram. Tente novamente.'}
        </p>
        {!expired && onRetry ? (
          <Button type="button" size="sm" variant="secondary" className="mt-2" onClick={onRetry}>
            Tentar novamente
          </Button>
        ) : null}
      </Alert>
    )
  }
  if (loading) {
    return (
      <div role="status" className="space-y-2">
        <span className="sr-only">Carregando previsões</span>
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    )
  }
  if (updateFailed) {
    return (
      <Alert variant="warning">A atualização falhou. Consulte o último extrato disponível.</Alert>
    )
  }
  return null
}
