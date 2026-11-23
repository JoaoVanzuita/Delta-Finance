import { Alert } from '@/components/ui/alert'
import { Dialog } from '@/components/ui/dialog'

import type { Integration } from '@/lib/api/finance'
import { AdvancedPluggyCredentialsSection } from './AdvancedPluggyCredentialsSection'

interface CredentialsDialogProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly integration: Integration | undefined
  readonly onSaved: (integration: Integration) => void
}

/**
 * Revisão de credenciais do Meu Pluggy a partir da página central.
 *
 * O formulário vive em `AdvancedPluggyCredentialsSection`; este diálogo apenas
 * fornece o contexto modal. O Client Secret continua write-only e é limpo ao
 * fechar.
 */
export function CredentialsDialog({ open, onClose, integration, onSaved }: CredentialsDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Credenciais do Meu Pluggy"
      description="Use a aplicação pessoal criada no Meu Pluggy; o Client Secret não é exibido depois de salvo."
      size="md"
    >
      <div className="space-y-4">
        {integration && integration.status === 'CREDENTIAL_FAILURE' ? (
          <Alert variant="warning">
            As credenciais atuais foram recusadas. Salvar novas credenciais validadas substitui a
            configuração anterior.
          </Alert>
        ) : null}

        <AdvancedPluggyCredentialsSection
          integration={integration}
          onSaved={(saved) => {
            onSaved(saved)
            onClose()
          }}
          onCancel={onClose}
        />
      </div>
    </Dialog>
  )
}
