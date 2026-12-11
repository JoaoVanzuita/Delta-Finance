import { PageHeader } from '@/components/ui/page-header'
import { PageFrame } from '@/components/ui/v2/PageFrame'
import { useSession } from '@/features/auth/hooks/useSession'

import { ManualEntryForm } from '../components/ManualEntryForm'

export function ManualEntryPage() {
  const { data: user } = useSession()

  return (
    <PageFrame width="narrow" className="space-y-6">
      <PageHeader back={{ to: '/transactions', label: 'Extrato' }} title="Novo lançamento" />

      <ManualEntryForm userId={user?.id} />
    </PageFrame>
  )
}
