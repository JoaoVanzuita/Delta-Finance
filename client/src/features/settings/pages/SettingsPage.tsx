import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { Landmark, Palette, ShieldCheck, Tag, Tags, UserRound } from 'lucide-react'

import { Alert } from '@/components/ui/alert'
import { PageHeader } from '@/components/ui/page-header'
import { PageFrame } from '@/components/ui/v2/PageFrame'
import { ListRow, ListSection } from '@/components/ui/v2'
import { connectionsApi } from '@/lib/api/finance'
import { queryKeys } from '@/lib/query-keys'
import { refreshSyncState } from '@/lib/sync-status'

import { usePullToSync } from '../hooks/usePullToSync'

/**
 * Pede a consulta de todas as conexões, com a mesma chamada do selo de cada
 * instituição (`POST /connections/{id}/sync`). Devolve quantas foram pedidas.
 */
async function syncAllConnections(queryClient: QueryClient) {
  const page = await queryClient.fetchQuery({
    queryKey: queryKeys.connections,
    queryFn: connectionsApi.connections,
  })
  const results = await Promise.allSettled(
    page.items.map((connection) => connectionsApi.syncConnection(connection.id)),
  )
  const accepted = results.filter((result) => result.status === 'fulfilled').length
  if (page.items.length > 0 && accepted === 0) {
    throw new Error('Nenhuma consulta foi aceita.')
  }
  return { requested: page.items.length, accepted }
}

const ROWS = [
  {
    key: 'instituicoes',
    icon: Landmark,
    tone: 'blue',
    title: 'Instituições',
    subtitle: 'Conexões do Meu Pluggy e atualização',
    href: '/settings/integration',
  },
  {
    key: 'categorias',
    icon: Tags,
    tone: 'orange',
    title: 'Categorias e regras',
    subtitle: 'Classificação dos lançamentos',
    href: '/categories',
  },
  {
    key: 'tags',
    icon: Tag,
    tone: 'violet',
    title: 'Tags',
    subtitle: 'Marcadores para somar compras',
    href: '/categories#tags',
  },
  {
    key: 'aparencia',
    icon: Palette,
    tone: 'sky',
    title: 'Aparência',
    subtitle: 'Sistema, claro ou escuro',
    href: '/settings/preferences',
  },
  {
    key: 'privacidade',
    icon: ShieldCheck,
    tone: 'green',
    title: 'Privacidade',
    subtitle: 'Exportação, desconexão e exclusão',
    href: '/settings/privacy',
  },
  {
    key: 'conta',
    icon: UserRound,
    tone: 'neutral',
    title: 'Conta',
    subtitle: 'Identidade, senha e sessão',
    href: '/account',
  },
] as const

/**
 * Índice de Configurações: uma lista de seções. Cada linha abre a página que já
 * existe. No celular, puxar para baixo no topo pede a consulta de todas as
 * conexões (mesma regra do selo de cada instituição).
 */
export function SettingsPage() {
  const queryClient = useQueryClient()
  const pull = useMutation({
    mutationFn: () => syncAllConnections(queryClient),
    onSettled: () => {
      refreshSyncState(queryClient)
    },
  })
  const pullRef = usePullToSync<HTMLDivElement>(() => {
    if (!pull.isPending) pull.mutate()
  }, true)

  return (
    <PageFrame width="narrow" ref={pullRef} className="space-y-4">
      <PageHeader title="Configurações" />

      {pull.isPending ? (
        <p role="status" className="text-copy text-ink-muted">
          Pedindo atualização das instituições…
        </p>
      ) : null}
      {pull.isSuccess ? (
        <p role="status" className="text-copy text-ink-muted">
          {pull.data.requested === 0
            ? 'Nenhuma instituição conectada.'
            : `Atualização pedida para ${pull.data.accepted} de ${pull.data.requested} instituições.`}
        </p>
      ) : null}
      {pull.isError ? (
        <Alert variant="danger" role="alert">
          Não foi possível pedir a atualização das instituições.
        </Alert>
      ) : null}

      <ListSection label="Seções de configurações">
        {ROWS.map((row) => (
          <ListRow
            key={row.key}
            icon={<row.icon />}
            tone={row.tone}
            title={row.title}
            subtitle={row.subtitle}
            href={row.href}
            chevron
          />
        ))}
      </ListSection>
    </PageFrame>
  )
}
