import { useState } from 'react'

import { RefreshCw, Settings2, Trash2 } from 'lucide-react'

import { DisplayNameEditor } from '@/components/DisplayNameEditor'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/cn'

import type { Connection, ReservedBalanceTreatment } from '@/lib/api/finance'
import { plural } from '@/lib/format'
import { connectionJourneyState } from '../journeyState'
import {
  connectionStatusLabels,
  coverageStateLabels,
  errorMessage,
  formatDateTime,
  formatOptionalDateTime,
  qualityActionLabels,
  qualityStateLabels,
  qualityVariant,
  requiresUserAction,
  syncRunStatusLabels,
} from '../syncLabels'
import { ConnectionIssueAction, type ConnectionIssueKind } from './ConnectionIssueAction'

interface InstitutionConnectionCardProps {
  readonly connection: Connection
  readonly configured: boolean
  readonly busy?: boolean
  readonly syncPending?: boolean
  readonly updatePending?: boolean
  readonly onSync: () => void
  readonly onOpenQuality: () => void
  readonly onUpdateAuthorization: (itemId: string) => Promise<unknown>
  readonly onRemove: () => void
  readonly onRename: (displayName: string) => Promise<unknown>
  readonly onResetName: () => Promise<unknown>
  readonly onTreatment: (treatment: ReservedBalanceTreatment) => void
  readonly onAction?: (kind: ConnectionIssueKind) => void
}

/**
 * Cartão de uma instituição conectada.
 *
 * Mostra nome local/original, código mascarado, estado canônico, cobertura,
 * timestamps separados, contagem agregada rotulada e ações administrativas.
 * “Desativar” e “excluir” vivem no diálogo de remoção, nunca aqui.
 */
export function InstitutionConnectionCard({
  connection,
  configured,
  busy = false,
  syncPending = false,
  updatePending = false,
  onSync,
  onOpenQuality,
  onUpdateAuthorization,
  onRemove,
  onRename,
  onResetName,
  onTreatment,
  onAction,
}: InstitutionConnectionCardProps) {
  const [editingAuthorization, setEditingAuthorization] = useState(false)
  const [newItemId, setNewItemId] = useState('')
  const [authorizationError, setAuthorizationError] = useState<string | null>(null)

  const state = connectionJourneyState(connection, configured)
  const pendingImport = state.key === 'IMPORT_PENDING'
  const unavailable = connection.status === 'ITEM_UNAVAILABLE'
  const actionRequired = requiresUserAction(connection.status)
  const coverageState = connection.quality?.coverageState ?? 'UNKNOWN'
  const coverageSummary = connection.quality?.coverageSummary
  const coverageUnknown =
    coverageState === 'UNKNOWN' || coverageState === 'ERROR' || !coverageSummary

  async function submitAuthorization() {
    if (!newItemId.trim()) {
      setAuthorizationError('Informe o novo código da conexão.')
      return
    }
    setAuthorizationError(null)
    try {
      await onUpdateAuthorization(newItemId.trim())
      setEditingAuthorization(false)
      setNewItemId('')
    } catch {
      setAuthorizationError(
        'Não foi possível validar o novo código. A autorização anterior foi mantida.',
      )
    }
  }

  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-body font-semibold text-ink">
            {connection.displayName ?? connection.institutionName ?? 'Instituição não informada'}
          </p>
          {connection.nameCustomized && connection.institutionName ? (
            <p className="mt-0.5 truncate text-caption text-ink-muted">
              Instituição no Pluggy: {connection.institutionName}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <Badge
            variant={
              state.tone === 'attention'
                ? 'warning'
                : state.tone === 'positive'
                  ? 'income'
                  : 'neutral'
            }
          >
            {state.label}
          </Badge>
          {unavailable ? (
            <Badge variant="warning">
              {connectionStatusLabels.ITEM_UNAVAILABLE ?? 'Conexão indisponível'}
            </Badge>
          ) : connection.quality ? (
            <Badge variant={qualityVariant(connection.quality.state)}>
              {qualityStateLabels[connection.quality.state] ?? connection.status}
            </Badge>
          ) : (
            <Badge variant="neutral">
              {connectionStatusLabels[connection.status] ?? connection.status}
            </Badge>
          )}
        </div>
      </div>

      <p className="mt-3 text-body-sm text-ink-muted">
        Última importação: {formatDateTime(connection.quality?.lastImportCompletedAt)}
      </p>

      <details className="mt-3 rounded-card border border-line">
        <summary className="min-h-11 cursor-pointer px-3 py-2 text-body-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
          Detalhes da conexão
        </summary>
        <div className="space-y-4 border-t border-line p-3 text-body-sm">
          <section aria-labelledby={`connection-origin-${connection.id}`}>
            <h3
              id={`connection-origin-${connection.id}`}
              className="text-caption font-semibold tracking-[0.04em] text-ink-muted uppercase"
            >
              Origem e atualização
            </h3>
            <dl className="mt-2 grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-caption text-ink-muted">Instituição atualizou</dt>
                <dd className="mt-0.5 text-ink">
                  {formatDateTime(connection.quality?.providerLastUpdatedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-ink-muted">Delta consultou</dt>
                <dd className="mt-0.5 text-ink">
                  {formatDateTime(connection.quality?.metadataCheckedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-ink-muted">Importação concluída</dt>
                <dd className="mt-0.5 text-ink">
                  {formatDateTime(connection.quality?.lastImportCompletedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-ink-muted">Última tentativa</dt>
                <dd className="mt-0.5 text-ink">
                  {connection.quality?.lastImportAttemptAt
                    ? `${formatDateTime(connection.quality.lastImportAttemptAt)}${
                        connection.quality.lastImportAttemptStatus
                          ? ` · ${syncRunStatusLabels[connection.quality.lastImportAttemptStatus] ?? connection.quality.lastImportAttemptStatus}`
                          : ''
                      }`
                    : 'não informado'}
                </dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby={`connection-authorization-${connection.id}`}>
            <h3
              id={`connection-authorization-${connection.id}`}
              className="text-caption font-semibold tracking-[0.04em] text-ink-muted uppercase"
            >
              Autorização e dados
            </h3>
            <dl className="mt-2 grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-caption text-ink-muted">Código da conexão</dt>
                <dd className="mt-0.5 break-all text-ink">
                  {connection.itemIdMasked ?? 'não informado'}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-ink-muted">Contas e cartões importados</dt>
                <dd className="numeric mt-0.5 text-ink">
                  {pendingImport ? 'em andamento' : (connection.accountCount ?? 0)}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-ink-muted">Próxima atualização automática</dt>
                <dd className="mt-0.5 text-ink">
                  {formatOptionalDateTime(connection.quality?.nextAutoSyncAt)}
                </dd>
              </div>
              {connection.consentExpiresAt ? (
                <div>
                  <dt className="text-caption text-ink-muted">Autorização válida até</dt>
                  <dd className="mt-0.5 text-ink">{formatDateTime(connection.consentExpiresAt)}</dd>
                </div>
              ) : null}
            </dl>
          </section>
        </div>
      </details>

      {connection.quality &&
      (connection.quality.action !== 'NONE' || coverageUnknown || coverageState !== 'COMPLETE') ? (
        <div className="mt-3 rounded-card border border-line bg-surface-muted p-3">
          {connection.quality.action !== 'NONE' ? (
            <p className="text-body-sm font-medium text-ink">
              {qualityActionLabels[connection.quality.action] ?? connection.quality.action}
            </p>
          ) : null}
          {coverageUnknown || coverageState !== 'COMPLETE' ? (
            <p className="mt-1 text-caption text-ink-muted">
              {coverageUnknown ? (
                'Dados compartilhados não verificados.'
              ) : (
                <>
                  {coverageStateLabels[coverageState] ?? 'Dados compartilhados não verificados'}
                  {' · '}
                  {plural(
                    coverageSummary?.knownProducts ?? 0,
                    'produto conhecido',
                    'produtos conhecidos',
                  )}
                  , {plural(coverageSummary?.pendingProducts ?? 0, 'pendente', 'pendentes')},{' '}
                  {plural(coverageSummary?.unknownProducts ?? 0, 'desconhecido', 'desconhecidos')}.
                </>
              )}
            </p>
          ) : null}
          {connection.quality.state === 'TEMPORARY_ERROR' ||
          connection.quality.state === 'PARTIAL' ||
          coverageState === 'ERROR' ? (
            <p className="mt-1 text-caption text-ink-muted">
              Os últimos dados compartilhados conhecidos continuam disponíveis.
            </p>
          ) : null}
        </div>
      ) : null}

      <label className="mt-4 flex flex-col gap-1 text-caption font-medium text-ink-muted">
        Saldos reservados
        <Select
          value={connection.reservedBalanceTreatment ?? 'UNKNOWN'}
          disabled={busy}
          onChange={(event) => onTreatment(event.target.value as ReservedBalanceTreatment)}
        >
          <option value="UNKNOWN">Herdar / não definido</option>
          <option value="INCLUDED_IN_BALANCE">Já incluído no saldo</option>
          <option value="SEPARATE_ASSET">Ativo separado</option>
        </Select>
      </label>

      {connection.lastErrorCode ? (
        <Alert variant={actionRequired ? 'warning' : 'info'} className="mt-4">
          {errorMessage(connection.lastErrorCode)}
        </Alert>
      ) : null}

      {pendingImport ? (
        <button
          type="button"
          onClick={() => onAction?.('check-data')}
          className="mt-3 inline-flex min-h-11 items-center text-body-sm font-semibold text-action hover:text-action-hover"
        >
          Acompanhar
        </button>
      ) : null}

      {state.key !== 'READY' && !pendingImport ? (
        <ConnectionIssueAction
          connection={connection}
          credentialsConfigured={configured}
          onAction={onAction}
          className="mt-4"
        />
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button
          size="sm"
          leadingIcon={<RefreshCw aria-hidden="true" className="size-4" />}
          disabled={busy}
          loading={syncPending}
          loadingLabel="Enfileirando…"
          onClick={onSync}
        >
          Verificar dados disponíveis
        </Button>
        <Button variant="secondary" size="sm" disabled={busy} onClick={onOpenQuality}>
          Ver atualização e dados compartilhados
        </Button>
        <Button
          variant="secondary"
          size="sm"
          leadingIcon={<Settings2 aria-hidden="true" className="size-4" />}
          disabled={busy}
          onClick={() => {
            setAuthorizationError(null)
            setEditingAuthorization((current) => !current)
            setNewItemId('')
          }}
        >
          {editingAuthorization ? 'Cancelar ajuste' : 'Atualizar autorização'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto text-expense hover:bg-expense-soft"
          leadingIcon={<Trash2 aria-hidden="true" className="size-4" />}
          disabled={busy}
          onClick={onRemove}
        >
          Remover
        </Button>
      </div>
      <p className="mt-2 text-caption text-ink-muted">
        Consulta e importa o que a instituição já disponibilizou. Não solicita atualização imediata
        à instituição.
      </p>

      <div className="mt-3">
        <DisplayNameEditor
          currentName={connection.displayName ?? null}
          originalName={connection.institutionName ?? null}
          customized={Boolean(connection.nameCustomized)}
          disabled={busy}
          onRename={onRename}
          onReset={onResetName}
        />
      </div>

      {editingAuthorization ? (
        <form
          noValidate
          className={cn('mt-3 space-y-2 rounded-card border border-line bg-surface-muted p-3')}
          onSubmit={(event) => {
            event.preventDefault()
            submitAuthorization()
          }}
        >
          <label
            htmlFor={`new-item-${connection.id}`}
            className="block text-body-sm font-medium text-ink"
          >
            Novo código da conexão
          </label>
          <p className="text-caption text-ink-muted">
            Use o código da nova autorização no Meu Pluggy — também chamado de Item ID. O servidor
            valida antes de reconciliar o histórico existente; um código inválido mantém a
            autorização anterior.
          </p>
          <Input
            id={`new-item-${connection.id}`}
            value={newItemId}
            onChange={(event) => setNewItemId(event.target.value)}
            autoComplete="off"
            aria-invalid={Boolean(authorizationError)}
            aria-describedby={authorizationError ? `new-item-error-${connection.id}` : undefined}
          />
          {authorizationError ? (
            <p
              id={`new-item-error-${connection.id}`}
              role="alert"
              className="text-caption text-expense"
            >
              {authorizationError}
            </p>
          ) : null}
          <Button type="submit" size="sm" disabled={busy} loading={updatePending}>
            Validar e reconciliar
          </Button>
        </form>
      ) : null}
    </Card>
  )
}
