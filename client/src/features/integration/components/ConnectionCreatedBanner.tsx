import { CircleCheck } from 'lucide-react'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

interface ConnectionCreatedBannerProps {
  /** ID interno da conexão criada, quando disponível em `location.state`. */
  readonly connectionId?: string | null
  readonly onDismiss: () => void
  readonly onViewResult?: () => void
}

/**
 * Confirmação após `?connected=1`.
 *
 * Não promete tempo real e não usa storage: a dispensa é apenas estado React. A
 * importação inicial pode continuar em segundo plano.
 */
export function ConnectionCreatedBanner({
  connectionId,
  onDismiss,
  onViewResult,
}: ConnectionCreatedBannerProps) {
  return (
    <Alert variant="success" role="status">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-semibold text-ink">
            <CircleCheck aria-hidden="true" className="size-4 text-income" />
            Instituição conectada
          </p>
          <p className="mt-1">
            A importação inicial pode continuar em segundo plano; você pode navegar. O resultado é
            atualizado ao concluir, sem prometer tempo real.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onViewResult ? (
            <Button variant="secondary" size="sm" onClick={onViewResult}>
              Ver resultado
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={onDismiss}>
            Dispensar
          </Button>
        </div>
      </div>
      {connectionId ? <p className="sr-only">Conexão criada.</p> : null}
    </Alert>
  )
}
