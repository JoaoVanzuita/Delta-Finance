import { useInfiniteQuery } from '@tanstack/react-query'

import { recurringApi, type RecurringRule } from '@/lib/api/finance'
import { queryKeys } from '@/lib/query-keys'

import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'

import { ACCOUNT_REMOVED } from '../labels'
import { AgendaFeedback } from './AgendaFeedback'
import { HistoryList } from './HistoryList'

export function RuleHistory({
  rule,
  onClose,
}: {
  readonly rule: RecurringRule
  readonly onClose: () => void
}) {
  const history = useInfiniteQuery({
    queryKey: queryKeys.recurringRuleHistory(rule.id),
    queryFn: ({ pageParam }) => recurringApi.history(rule.id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  })
  const entries = history.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <Dialog open onClose={onClose} title={`Histórico de ${rule.name}`} size="lg">
      <div className="space-y-3">
        {rule.account == null && rule.state !== 'ENDED' ? (
          <p className="text-body-sm text-ink">{ACCOUNT_REMOVED}</p>
        ) : null}
        <AgendaFeedback
          loading={history.isPending}
          error={history.error}
          onRetry={() => void history.refetch()}
        />
        <HistoryList entries={entries} currency={rule.currency} />
        {history.hasNextPage ? (
          <Button type="button" variant="secondary" onClick={() => void history.fetchNextPage()}>
            Carregar mais
          </Button>
        ) : null}
      </div>
    </Dialog>
  )
}
