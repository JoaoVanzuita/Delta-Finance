import type { ReactNode } from 'react'

import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import type { DashboardSummary } from '@/features/dashboard/api'
import { MoneyText } from '@/features/dashboard/visibility'
import type { Connection, SyncStatus } from '@/lib/api/finance'
import { cn } from '@/lib/cn'
import { formatDate, plural } from '@/lib/format'

interface DashboardAttentionProps {
  readonly summary: DashboardSummary
  readonly syncStatus?: SyncStatus
  readonly syncError: boolean
  readonly syncLoading: boolean
  readonly onRetrySync: () => void
  /** Link para transações preservando o recorte aplicável do Dashboard. */
  readonly transactionHref?: string
}

const ACTION_STATUSES = new Set([
  'AUTHORIZATION_EXPIRED',
  'CREDENTIAL_FAILURE',
  'ACTION_REQUIRED',
  'ITEM_UNAVAILABLE',
])

const TEMPORARY_CODES = new Set([
  'RATE_LIMITED',
  'TIMEOUT',
  'PROVIDER_UNAVAILABLE',
  'IMPORT_FAILED',
  'RESOURCES_UNAVAILABLE',
])

const ACTION_MESSAGES: Record<string, string> = {
  USER_AUTHORIZATION_EXPIRED: 'Renove a autorização anual no Meu Pluggy.',
  CONSENT_EXPIRED: 'A autorização bancária expirou; renove no Meu Pluggy.',
  CREDENTIAL_FAILURE: 'Revise o Client ID e o Client Secret da integração.',
  LOGIN_ERROR: 'A instituição recusou o acesso; reabra a conexão no Meu Pluggy.',
  CONNECTION_UNAVAILABLE: 'A conexão não está disponível; reconecte a instituição.',
  ITEM_UNAVAILABLE: 'A conexão não está disponível; reconecte a instituição.',
}

const DEFAULT_ACTION_MESSAGE = 'A conexão precisa ser revista para voltar a sincronizar.'

interface AttentionItem {
  readonly key: string
  readonly tone: 'warning' | 'info' | 'expense'
  readonly title: string
  readonly count?: number
  readonly description: ReactNode
  readonly actionLabel: string
  readonly actionTo?: string
  readonly onAction?: () => void
}

function actionMessage(connection: Connection): string {
  if (connection.lastErrorCode && ACTION_MESSAGES[connection.lastErrorCode]) {
    return ACTION_MESSAGES[connection.lastErrorCode] ?? DEFAULT_ACTION_MESSAGE
  }
  return DEFAULT_ACTION_MESSAGE
}

function invoiceDueLabel(daysUntilDue: number): string {
  if (daysUntilDue < 0) {
    return `Vencida há ${plural(Math.abs(daysUntilDue), 'dia', 'dias')}.`
  }
  if (daysUntilDue === 0) {
    return 'Vence hoje.'
  }
  return `Vence em ${plural(daysUntilDue, 'dia', 'dias')}.`
}

/**
 * Atenção acionável: somente pendências com um próximo passo real.
 *
 * Cada item tem uma única ação. Sem itens, a seção desaparece e resta apenas um
 * status compacto “Tudo em dia”, que não conta como bloco primário. “Sem categoria”
 * permanece no gráfico/tabela de categorias.
 */
export function DashboardAttention({
  summary,
  syncStatus,
  syncError,
  syncLoading,
  onRetrySync,
  transactionHref = '/transactions',
}: DashboardAttentionProps) {
  const connections = syncStatus?.connections ?? []
  const quality = summary.balanceQuality
  const actionConnections = connections.filter((connection) =>
    ACTION_STATUSES.has(connection.status),
  )
  const temporaryFailures = connections.filter(
    (connection) =>
      !ACTION_STATUSES.has(connection.status) &&
      Boolean(connection.lastErrorCode && TEMPORARY_CODES.has(connection.lastErrorCode)),
  )
  const pendingCount = summary.pendingCount ?? 0
  const pendingIncome = summary.pendingIncome ?? '0.00'
  const pendingExpenses = summary.pendingExpenses ?? '0.00'
  const matches = summary.toConfirmCount ?? summary.pendingInternalMatches ?? 0
  const invoice = summary.nextInvoice
  const items: AttentionItem[] = []

  if (pendingCount > 0) {
    items.push({
      key: 'pending-transactions',
      tone: 'warning',
      title: 'Transações pendentes',
      count: pendingCount,
      description: (
        <>
          A receber <MoneyText value={pendingIncome} className="font-semibold text-income" /> · A
          pagar <MoneyText value={pendingExpenses} className="font-semibold text-expense" />. Não
          entram nos totais até serem efetivadas.
        </>
      ),
      actionLabel: 'Revisar transações',
      actionTo: transactionHref,
    })
  }

  if (matches > 0) {
    items.push({
      key: 'internal-matches',
      tone: 'info',
      title: 'Lançamentos para confirmar',
      count: matches,
      description:
        'Transferências entre contas próprias e pagamentos de fatura neste recorte ainda dependem da sua decisão.',
      actionLabel: 'Revisar lançamentos',
      actionTo: withToConfirm(transactionHref),
    })
  }

  if (invoice) {
    items.push({
      key: 'invoice-due',
      tone: invoice.overdue ? 'expense' : 'warning',
      title: `Fatura de ${invoice.cardLabel}`,
      description: (
        <>
          Vencimento em {formatDate(invoice.dueDate)}. {invoiceDueLabel(invoice.daysUntilDue)} Saldo
          em aberto <MoneyText value={invoice.outstanding} className="font-semibold text-ink" />.
        </>
      ),
      actionLabel: 'Revisar fatura',
      actionTo: `/invoices/${invoice.invoiceId}`,
    })
  }

  const actionRequiredCount = Math.max(quality.actionRequiredCount, actionConnections.length)
  const temporaryErrorCount = Math.max(quality.temporaryErrorCount, temporaryFailures.length)

  if (actionRequiredCount > 0) {
    const names = actionConnections
      .slice(0, 3)
      .map((connection) => connection.institutionName ?? connection.displayName ?? 'Conexão')
    items.push({
      key: 'connection-action',
      tone: 'warning',
      title: 'Conexão precisa de revisão',
      count: actionRequiredCount || undefined,
      description:
        names.length > 0
          ? `${names.join(', ')}${actionConnections.length > 3 ? ` e mais ${actionConnections.length - 3}` : ''}. ${actionConnections[0] ? actionMessage(actionConnections[0]) : ''}`.trim()
          : 'Uma conexão bancária precisa ser revista para voltar a sincronizar.',
      actionLabel: 'Revisar conexões',
      actionTo: '/settings/integration',
    })
  } else if (temporaryErrorCount > 0) {
    items.push({
      key: 'temporary-failure',
      tone: 'info',
      title: 'Falha temporária na atualização',
      description:
        'A instituição não respondeu na última tentativa. Os dados já importados continuam disponíveis e uma nova sincronização será tentada.',
      actionLabel: 'Ver conexões',
      actionTo: '/settings/integration',
    })
  }

  if (syncError) {
    items.push({
      key: 'sync-error',
      tone: 'warning',
      title: 'Estado da sincronização indisponível',
      description:
        'Não foi possível consultar as conexões agora. Saldo, resultado e movimentações já importados continuam disponíveis.',
      actionLabel: 'Tentar novamente',
      onAction: onRetrySync,
    })
  }

  if (items.length === 0) {
    return (
      <p role="status" className="text-caption text-ink-muted">
        {syncLoading ? 'Verificando pendências…' : 'Tudo em dia.'}
      </p>
    )
  }

  return (
    <section
      data-dashboard-block="attention"
      aria-labelledby="attention-heading"
      className="space-y-3"
    >
      <div>
        <h2 id="attention-heading" className="text-section-title font-semibold text-ink">
          Precisa de atenção
        </h2>
      </div>

      <ul className="grid gap-2 lg:grid-cols-2">
        {items.map((item) => (
          <li
            key={item.key}
            className={cn(
              'rounded-card border p-3',
              item.tone === 'warning'
                ? 'border-warning/40 bg-warning-soft'
                : item.tone === 'expense'
                  ? 'border-expense/30 bg-expense-soft'
                  : 'border-info/40 bg-info-soft',
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-body-sm font-semibold text-ink">
                  {item.title}
                  {item.count ? (
                    <Badge
                      variant={item.tone === 'expense' ? 'expense' : 'warning'}
                      className="ml-2 align-middle"
                    >
                      {item.count}
                    </Badge>
                  ) : null}
                </p>
                <p className="mt-1 text-caption leading-relaxed text-ink-muted">
                  {item.description}
                </p>
              </div>
              {item.actionTo ? (
                <Link
                  to={item.actionTo}
                  className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'shrink-0')}
                >
                  {item.actionLabel}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={item.onAction}
                  className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'shrink-0')}
                >
                  {item.actionLabel}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function withToConfirm(href: string): string {
  const [path, query = ''] = href.split('?')
  const params = new URLSearchParams(query)
  params.set('toConfirm', 'true')
  return `${path}?${params.toString()}`
}
