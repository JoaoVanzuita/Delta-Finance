import { AlertTriangle, ArrowRight, Clock, Info } from 'lucide-react'

import { cn } from '@/lib/cn'

import type { Connection } from '@/lib/api/finance'
import type { JourneyState } from '../journeyState'
import { connectionJourneyState } from '../journeyState'

export type ConnectionIssueKind =
  | 'reauthorize'
  | 'review-credentials'
  | 'update-authorization'
  | 'wait'
  | 'check-data'
  | 'check-coverage'

interface ConnectionIssueActionProps {
  readonly connection: Connection
  readonly credentialsConfigured?: boolean
  readonly onAction?: (kind: ConnectionIssueKind) => void
  readonly className?: string
}

interface IssueContent {
  readonly text: string
  readonly actionLabel: string | null
  readonly kind: ConnectionIssueKind | null
  readonly tone: 'attention' | 'neutral'
}

function contentFor(state: JourneyState, connection: Connection): IssueContent | null {
  switch (state.key) {
    case 'INVALID_CREDENTIALS':
      return {
        text: 'Revise o Client ID e o Client Secret do Meu Pluggy.',
        actionLabel: 'Revisar credenciais',
        kind: 'review-credentials',
        tone: 'attention',
      }
    case 'ACTION_REQUIRED':
      if (connection.status === 'CREDENTIAL_FAILURE') {
        return {
          text: 'Revise o Client ID e o Client Secret do Meu Pluggy.',
          actionLabel: 'Revisar credenciais',
          kind: 'review-credentials',
          tone: 'attention',
        }
      }
      if (connection.status === 'ITEM_UNAVAILABLE') {
        return {
          text: 'A conexão não está disponível; reconecte a instituição.',
          actionLabel: 'Atualizar autorização',
          kind: 'update-authorization',
          tone: 'attention',
        }
      }
      return {
        text: 'Reautorize a instituição no Meu Pluggy e atualize o código da conexão.',
        actionLabel: 'Atualizar autorização',
        kind: 'reauthorize',
        tone: 'attention',
      }
    case 'TEMPORARY_ERROR':
      return {
        text: 'O provedor não respondeu; os dados anteriores continuam disponíveis.',
        actionLabel: 'Aguardar nova tentativa',
        kind: 'wait',
        tone: 'attention',
      }
    case 'IMPORT_PENDING':
      return {
        text: 'A importação inicial está em andamento.',
        actionLabel: 'Acompanhar',
        kind: 'check-data',
        tone: 'neutral',
      }
    case 'PARTIAL':
      return {
        text: 'Parte dos produtos foi importada; veja a cobertura.',
        actionLabel: 'Ver qualidade e cobertura',
        kind: 'check-coverage',
        tone: 'neutral',
      }
    case 'NO_DATA':
      return {
        text: 'Sem dados encontrados até agora; verifique a cobertura antes de concluir que a instituição não tem produtos.',
        actionLabel: 'Ver qualidade e cobertura',
        kind: 'check-coverage',
        tone: 'neutral',
      }
    default:
      return null
  }
}

const ICONS = {
  attention: AlertTriangle,
  neutral: Info,
} as const

/**
 * Um único próximo passo para o estado da conexão.
 *
 * Nunca mostra código técnico ou nome de endpoint como mensagem principal.
 */
export function ConnectionIssueAction({
  connection,
  credentialsConfigured = true,
  onAction,
  className,
}: ConnectionIssueActionProps) {
  const state = connectionJourneyState(connection, credentialsConfigured)
  const content = contentFor(state, connection)
  if (!content) return null

  const Icon = content.tone === 'attention' ? ICONS.attention : ICONS.neutral

  return (
    <div
      className={cn(
        'rounded-card border p-3',
        content.tone === 'attention'
          ? 'border-warning/40 bg-warning-soft'
          : 'border-line bg-surface-muted',
        className,
      )}
    >
      <p className="flex items-start gap-2 text-body-sm text-ink">
        <Icon
          aria-hidden="true"
          className={cn(
            'mt-0.5 size-4 shrink-0',
            content.tone === 'attention' ? 'text-warning' : 'text-ink-muted',
          )}
        />
        <span>
          <strong className="font-semibold">{state.label}.</strong> {content.text}
        </span>
      </p>
      {content.actionLabel ? (
        <button
          type="button"
          onClick={() => (content.kind ? onAction?.(content.kind) : undefined)}
          className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-body-sm font-semibold text-action hover:text-action-hover"
        >
          {content.kind === 'wait' ? (
            <Clock aria-hidden="true" className="size-4" />
          ) : (
            <ArrowRight aria-hidden="true" className="size-4" />
          )}
          {content.actionLabel}
        </button>
      ) : null}
    </div>
  )
}
