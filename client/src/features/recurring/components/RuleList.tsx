import type { RecurringRule } from '@/lib/api/finance'
import { formatDate } from '@/lib/format'

import { Button } from '@/components/ui/button'
import { ListSection } from '@/components/ui/v2'

import { ACCOUNT_REMOVED, FREQUENCIES, RULE_STATES } from '../labels'
import { RuleLifecycle } from './RuleLifecycle'

export function RuleList({
  rules,
  onEdit,
  onHistory,
}: {
  readonly rules: readonly RecurringRule[]
  readonly onEdit: (rule: RecurringRule) => void
  readonly onHistory: (rule: RecurringRule) => void
}) {
  return (
    <ListSection title="Regras">
      {rules
        .filter((rule) => rule.state !== 'ENDED')
        .map((rule) => (
          <li key={rule.id} aria-label={rule.name} className="space-y-2 px-4 py-3">
            <div>
              <h3 className="text-copy font-medium text-ink">{rule.name}</h3>
              <p className="text-secondary text-ink-muted">
                {rule.state === 'PAUSED' ? (
                  <>
                    <span>{RULE_STATES[rule.state]}</span>
                    {' · '}
                  </>
                ) : null}
                {FREQUENCIES[rule.frequency]}
                {rule.state === 'ACTIVE' && rule.nextExpectedOn
                  ? ` · Próxima data: ${formatDate(rule.nextExpectedOn)}`
                  : ''}
              </p>
              {rule.account == null ? (
                <p className="text-secondary text-attention">{ACCOUNT_REMOVED}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {rule.actions.includes('EDIT') ? (
                <Button type="button" variant="secondary" onClick={() => onEdit(rule)}>
                  Editar
                </Button>
              ) : null}
              <RuleLifecycle rule={rule} />
              <Button type="button" variant="ghost" onClick={() => onHistory(rule)}>
                Histórico
              </Button>
            </div>
          </li>
        ))}
    </ListSection>
  )
}
