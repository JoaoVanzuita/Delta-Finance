import type { DashboardSummary } from '@/features/dashboard/api'

export const ACTION_STATUSES = new Set([
  'AUTHORIZATION_EXPIRED',
  'CREDENTIAL_FAILURE',
  'ACTION_REQUIRED',
  'ITEM_UNAVAILABLE',
])

export function hasAttention(summary: DashboardSummary, connectionActionCount: number): boolean {
  return (
    Boolean(summary.nextInvoice) ||
    (summary.toConfirmCount ?? summary.pendingInternalMatches ?? 0) > 0 ||
    Math.max(summary.balanceQuality.actionRequiredCount, connectionActionCount) > 0
  )
}
