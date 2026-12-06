import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'

interface DashboardAnalysisDialogProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly description?: ReactNode
  readonly children: ReactNode
}

/**
 * Modal amplo da análise do Início.
 *
 * A largura de 4xl dá espaço suficiente ao donut e à lista sem esticar o
 * conteúdo pela janela inteira; mantém o mesmo recorte, as abas e o drill-down.
 */
export function DashboardAnalysisDialog({
  open,
  onClose,
  description = 'Evolução e distribuições do recorte atual.',
  children,
}: DashboardAnalysisDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Análise do período"
      description={description}
      size="xl"
      bodyClassName="space-y-4"
      footer={
        <Button type="button" variant="secondary" onClick={onClose}>
          Voltar ao resumo
        </Button>
      }
    >
      {children}
    </Dialog>
  )
}
