import { PageHeader } from '@/components/ui/page-header'

import { ConnectionOnboardingWizard } from '../components/ConnectionOnboardingWizard'

/**
 * Página do wizard de conexão.
 *
 * Rota filha da área de integração, sem alterar a rota existente. O contexto de
 * origem e a etapa são lidos da URL pelo próprio wizard.
 */
export function ConnectionOnboardingPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        overline="Instituições conectadas"
        title="Conectar instituição"
        description="Autorize a instituição no Meu Pluggy e informe o código da conexão. A importação inicial continua em segundo plano."
      />
      <ConnectionOnboardingWizard />
    </div>
  )
}
