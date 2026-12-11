import { PageHeader } from '@/components/ui/page-header'
import { PageFrame } from '@/components/ui/v2/PageFrame'

import { ConnectionOnboardingWizard } from '../components/ConnectionOnboardingWizard'

/**
 * Página do wizard de conexão.
 *
 * Rota filha da área de integração, sem alterar a rota existente. O contexto de
 * origem e a etapa são lidos da URL pelo próprio wizard.
 */
export function ConnectionOnboardingPage() {
  return (
    <PageFrame width="narrow" className="space-y-6">
      <PageHeader title="Conectar instituição" />
      <ConnectionOnboardingWizard />
    </PageFrame>
  )
}
