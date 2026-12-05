import type { components } from '@/lib/api/schema'

type SearchCoverageStatus = components['schemas']['SearchCoverage']['status']

/** Texto da cobertura da busca, usado pela lista e pela barra de totais. */
export function coverageLabel(status: string, indexed: number, totalCount: number): string {
  switch (status as SearchCoverageStatus) {
    case 'FULL':
      return 'busca em todo o histórico'
    case 'PARTIAL':
      return `busca parcial (${indexed} de ${totalCount})`
    case 'REBUILDING':
      return 'busca em atualização'
    case 'UNAVAILABLE':
      return 'busca indisponível'
    default:
      return 'cobertura da busca não confirmada'
  }
}
