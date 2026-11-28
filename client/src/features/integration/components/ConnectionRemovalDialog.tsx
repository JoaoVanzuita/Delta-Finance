import { useState } from 'react'

import { Trash2, Unplug } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'

import type { Connection } from '@/lib/api/finance'
import { plural } from '@/lib/format'

interface ConnectionRemovalDialogProps {
  readonly open: boolean
  readonly connection: Connection | null
  readonly busy?: boolean
  readonly onClose: () => void
  readonly onConfirm: (deleteHistory: boolean) => void
}

/**
 * Diálogo de remoção com duas consequências explícitas.
 *
 * “Desativar e manter dados” é a opção segura e vem primeiro. “Excluir conexão
 * e dados” exige confirmação deliberada e informa que notas/categorizações ficam
 * apenas como metadados históricos.
 */
export function ConnectionRemovalDialog({
  open,
  connection,
  busy = false,
  onClose,
  onConfirm,
}: ConnectionRemovalDialogProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)

  function handleClose() {
    setConfirmDelete(false)
    onClose()
  }

  function handleConfirm(deleteHistory: boolean) {
    setConfirmDelete(false)
    onConfirm(deleteHistory)
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Remover conexão"
      description="As duas opções interrompem novas sincronizações desta conexão. Escolha o que deve acontecer com os dados importados."
      size="md"
      busy={busy}
    >
      {connection ? (
        <div className="space-y-4">
          <div className="rounded-card border border-line bg-surface-muted p-3">
            <p className="text-body-sm font-semibold text-ink">
              {connection.displayName ?? connection.institutionName ?? 'Conexão'}
            </p>
            <p className="mt-1 text-caption text-ink-muted">
              {plural(connection.accountCount ?? 0, 'item importado', 'itens importados')} · código{' '}
              {connection.itemIdMasked ?? 'não informado'}
            </p>
          </div>

          <div className="rounded-card border border-line bg-surface p-3">
            <p className="flex items-center gap-2 text-body-sm font-semibold text-ink">
              <Unplug aria-hidden="true" className="size-4 text-ink-muted" />
              Desativar e manter dados
            </p>
            <p className="mt-1 text-body-sm text-ink-muted">
              Interrompe novas sincronizações e tira as contas importadas dos saldos correntes. O
              histórico importado, as faturas e os relatórios permanecem consultáveis. Esta ação é
              reversível por nova autorização válida.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              loading={busy}
              loadingLabel="Desativando…"
              onClick={() => handleConfirm(false)}
            >
              Desativar e manter dados
            </Button>
          </div>

          <div className="rounded-card border border-expense/35 bg-expense-soft p-3">
            <p className="flex items-center gap-2 text-body-sm font-semibold text-ink">
              <Trash2 aria-hidden="true" className="size-4 text-expense" />
              Excluir conexão e dados
            </p>
            <p className="mt-1 text-body-sm text-ink-muted">
              Apaga as transações, faturas e investimentos importados por esta conexão e o histórico
              operacional dela. Contas manuais, lançamentos manuais, categorias e demais conexões
              são preservados. Notas e categorizações das transações importadas ficam apenas como
              metadados históricos, sem recompor saldos ou relatórios. Esta ação não é reversível.
            </p>
            <label className="mt-3 flex min-h-11 items-start gap-2 text-body-sm text-ink">
              <input
                type="checkbox"
                checked={confirmDelete}
                onChange={(event) => setConfirmDelete(event.target.checked)}
                disabled={busy}
                className="mt-1 size-4 rounded border-line"
              />
              <span>Entendo que as transações importadas serão apagadas definitivamente.</span>
            </label>
            <Button
              variant="danger"
              size="sm"
              className="mt-3"
              disabled={!confirmDelete || busy}
              loading={busy}
              loadingLabel="Excluindo…"
              onClick={() => handleConfirm(true)}
            >
              Excluir conexão e dados
            </Button>
          </div>

          <div className="flex justify-end">
            <Button variant="ghost" onClick={handleClose} disabled={busy}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  )
}
