import type { components } from '@/lib/api/schema'

import { api } from '../client'

/** Perna da sugestão decifrada pelo backend; o cliente nunca recalcula valores. */
export interface InternalMatchLegView {
  readonly id: string
  readonly description: string
  readonly accountId: string
  readonly accountName: string
  readonly postedOn: string
  readonly amount: string
  readonly currency: string
  readonly status: string
}

type InternalMatchSchema = components['schemas']['InternalMatch']

/**
 * Contrato aditivo da reconciliação (F04).
 *
 * A extensão local mantém a tela compilando enquanto o schema gerado não expõe as pernas;
 * quando o OpenAPI passar a declará-las, a interseção continua compatível.
 */
export type InternalMatch = InternalMatchSchema & {
  readonly debit?: InternalMatchLegView | null
  readonly credit?: InternalMatchLegView | null
  readonly differenceAmount?: string | null
  readonly differenceDays?: number | null
}

type InternalMatchPageSchema = components['schemas']['InternalMatchPage']

export type InternalMatchPage = Omit<InternalMatchPageSchema, 'items'> & {
  readonly items: InternalMatch[]
}
export type InternalMatchStatus = InternalMatch['status']

export const reconciliationApi = {
  internalMatches: (status: InternalMatchStatus = 'PENDING', cursor?: string) =>
    api.get<InternalMatchPage>(
      `/internal-matches?status=${status}&limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  confirmMatch: (id: string) => api.post<InternalMatch>(`/internal-matches/${id}/confirm`),
  rejectMatch: (id: string) => api.post<InternalMatch>(`/internal-matches/${id}/reject`),
  undoMatch: (id: string) => api.post<InternalMatch>(`/internal-matches/${id}/undo`),
  decideManually: (transactionId: string, counterpartTransactionId?: string) =>
    api.post<components['schemas']['ManualMatchOutcome']>('/internal-matches', {
      transactionId,
      ...(counterpartTransactionId ? { counterpartTransactionId } : {}),
    }),
}
