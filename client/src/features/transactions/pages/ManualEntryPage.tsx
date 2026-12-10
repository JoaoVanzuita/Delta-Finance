import { PageHeader } from '@/components/ui/page-header'
import { useSession } from '@/features/auth/hooks/useSession'

import { ManualEntryForm } from '../components/ManualEntryForm'

export function ManualEntryPage() {
  const { data: user } = useSession()

  return (
    <div className="w-full max-w-3xl space-y-6">
      <PageHeader
        back={{ to: '/transactions', label: 'Extrato' }}
        title="Novo lançamento"
        description="Registre receitas, despesas, transferências, estornos, reembolsos e ajustes."
      />

      <ManualEntryForm userId={user?.id} />
    </div>
  )
}
