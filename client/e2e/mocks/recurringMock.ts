/**
 * Estado sintético da F07 para auditorias e percursos e2e. Não há dados reais: nomes,
 * quantias e datas são fictícios.
 */
type State = 'UPCOMING' | 'DUE' | 'OVERDUE' | 'MATCHED' | 'SKIPPED'

interface Occurrence {
  id: string
  ruleId: string
  name: string
  state: State
  expectedOn: string
  amount: string | null
  version: number
}

interface Entry {
  id: string
  at: string
  action: string
  expectedOn: string | null
  occurrenceId: string | null
  transactionId: string | null
}

export interface RecurringMockResponse {
  readonly status: number
  readonly body: unknown
}

const ACCOUNT = { id: 'acc-bank', name: 'Conta principal' }
const TRANSACTIONS = [
  { id: 'rec-tx-1', day: '04' },
  { id: 'rec-tx-2', day: '05' },
]

export function createRecurringMock(today = () => new Date().toISOString().slice(0, 10)) {
  const occurrences = new Map<string, Occurrence>()
  const matches = new Map<string, string>()
  const ignored = new Set<string>()
  const history: Entry[] = []
  let horizon = { horizonDays: 90, version: 0 }
  let rule = {
    version: 1,
    state: 'ACTIVE' as 'ACTIVE' | 'PAUSED' | 'ENDED',
    name: 'Aluguel',
    amount: '1000.00' as string | null,
  }
  let created = true
  /** Intervalo sem geração: as datas dele não voltam depois da retomada. */
  let paused: { from: string; until: string | null } | null = null

  function stateOf(occurrence: Occurrence): State {
    if (occurrence.state === 'MATCHED' || occurrence.state === 'SKIPPED') return occurrence.state
    const now = today()
    return occurrence.expectedOn > now
      ? 'UPCOMING'
      : occurrence.expectedOn === now
        ? 'DUE'
        : 'OVERDUE'
  }

  function forMonth(month: string): Occurrence | null {
    const id = `occ-${month}`
    const existing = occurrences.get(id)
    if (existing) return existing
    // Pausada ou encerrada não gera datas novas.
    const date = `${month}-05`
    const skippedByPause =
      paused != null && date >= paused.from && (paused.until == null || date < paused.until)
    if (!created || rule.state !== 'ACTIVE' || skippedByPause) return null
    const occurrence: Occurrence = {
      id,
      ruleId: 'rule-1',
      name: rule.name,
      state: 'UPCOMING',
      expectedOn: date,
      amount: rule.amount,
      version: 1,
    }
    occurrences.set(id, occurrence)
    return occurrence
  }

  const view = (occurrence: Occurrence) => ({
    ...occurrence,
    state: stateOf(occurrence),
    amountMode: 'FIXED',
    currency: 'BRL',
    direction: 'EXPENSE',
    accountId: ACCOUNT.id,
    account: ACCOUNT,
    category: null,
    inAgenda: true,
  })

  const transaction = (id: string, month: string) => ({
    id,
    status: 'POSTED',
    postedOn: `${month}-${TRANSACTIONS.find((item) => item.id === id)?.day ?? '05'}`,
    effectiveAmount: '-980.00',
    currency: 'BRL',
    direction: 'EXPENSE',
    account: ACCOUNT,
    category: null,
    description: 'Débito sintético',
    source: 'MANUAL',
  })

  const group = (amount: string | null, openCount: number) => ({
    knownAmount: amount,
    openCount,
    unknownCount: 0,
    partial: false,
  })

  const impact = (occurrence: Occurrence, opening: boolean) => {
    const open = group(occurrence.amount, 1)
    const settled = group('0.00', 0)
    return {
      month: occurrence.expectedOn.slice(0, 7),
      direction: 'EXPENSE',
      currency: 'BRL',
      scope: 'MONTH_ALL',
      before: opening ? settled : open,
      after: opening ? open : settled,
      difference: opening ? null : { magnitude: '20.00', relation: 'LOWER' },
    }
  }

  const ruleView = () => ({
    id: 'rule-1',
    ...rule,
    effectiveOn: today(),
    direction: 'EXPENSE',
    accountId: ACCOUNT.id,
    account: ACCOUNT,
    currency: 'BRL',
    categoryId: null,
    category: null,
    frequency: 'MONTHLY',
    firstExpectedOn: '2027-04-05',
    amountMode: 'FIXED',
    nextExpectedOn: rule.state === 'ACTIVE' ? `${today().slice(0, 7)}-05` : null,
    generatedFrom: null,
    generatedThrough: null,
    actions:
      rule.state === 'ENDED' ? [] : ['EDIT', rule.state === 'ACTIVE' ? 'PAUSE' : 'RESUME', 'END'],
  })

  const record = (action: string, occurrence?: Occurrence, transactionId?: string) =>
    history.unshift({
      id: `history-${history.length + 1}`,
      at: `${today()}T12:00:00Z`,
      action,
      expectedOn: occurrence?.expectedOn ?? null,
      occurrenceId: occurrence?.id ?? null,
      transactionId: transactionId ?? null,
    })

  const entryView = (entry: Entry) => ({
    id: entry.id,
    at: entry.at,
    actor: 'OWNER',
    action: entry.action,
    version: 1,
    effectiveOn: null,
    reason: null,
    occurrenceId: entry.occurrenceId,
    expectedOn: entry.expectedOn,
    transaction: entry.transactionId
      ? {
          id: entry.transactionId,
          postedOn: transaction(entry.transactionId, (entry.expectedOn as string).slice(0, 7))
            .postedOn,
          amount: '-980.00',
          description: 'Débito sintético',
        }
      : null,
    terms: null,
  })

  const ok = (body: unknown): RecurringMockResponse => ({ status: 200, body })

  function handle(method: string, url: URL, body: unknown): RecurringMockResponse | null {
    const path = url.pathname.replace('/api/v1', '')
    if (!path.startsWith('/recurring')) return null
    const input = (body ?? {}) as {
      readonly horizonDays: number
      readonly name: string
      readonly amount: string | null
      readonly action: string
      readonly mode: string
      readonly transactionId: string
    }

    if (path === '/recurring/settings') {
      if (method === 'PUT') {
        horizon = { horizonDays: input.horizonDays, version: horizon.version + 1 }
      }
      return ok({ ...horizon, today: today(), endsOn: today() })
    }
    if (path === '/recurring/rules') {
      if (method === 'POST') {
        created = true
        rule = { version: 1, state: 'ACTIVE', name: input.name, amount: input.amount }
        record('CREATED')
        return { status: 201, body: ruleView() }
      }
      return ok({ items: created ? [ruleView()] : [], nextCursor: null })
    }
    if (path === '/recurring/rules/rule-1' && method === 'PATCH') {
      rule = { ...rule, version: rule.version + 1, name: input.name, amount: input.amount }
      for (const occurrence of occurrences.values()) {
        if (stateOf(occurrence) === 'UPCOMING') {
          occurrence.name = rule.name
          occurrence.amount = rule.amount
        }
      }
      record('EDITED')
      return ok(ruleView())
    }
    if (path === '/recurring/rules/rule-1/lifecycle') {
      const action = String(input.action) as 'PAUSE' | 'RESUME' | 'END'
      const next = { PAUSE: 'PAUSED', RESUME: 'ACTIVE', END: 'ENDED' } as const
      if (action === 'PAUSE') paused = { from: today(), until: null }
      if (action === 'RESUME' && paused) paused = { ...paused, until: today() }
      rule = { ...rule, version: rule.version + 1, state: next[action] }
      if (action !== 'RESUME') {
        for (const [id, occurrence] of occurrences) {
          if (stateOf(occurrence) === 'UPCOMING') occurrences.delete(id)
        }
      }
      record(({ PAUSE: 'PAUSED', RESUME: 'RESUMED', END: 'ENDED' } as const)[action])
      return ok(ruleView())
    }
    if (path === '/recurring/rules/rule-1/history') {
      return ok({ items: history.map(entryView), nextCursor: null })
    }
    if (path === '/recurring/occurrences') {
      const occurrence = forMonth((url.searchParams.get('from') as string).slice(0, 7))
      const end = new Date(`${today()}T00:00:00Z`)
      end.setUTCDate(end.getUTCDate() + horizon.horizonDays - 1)
      const visible = occurrence && occurrence.expectedOn <= end.toISOString().slice(0, 10)
      return ok({
        items: visible ? [view(occurrence)] : [],
        nextCursor: null,
        today: today(),
        zone: 'America/Sao_Paulo',
        generatedThrough: today(),
        coverage: { complete: true, gapFrom: null, gapTo: null },
      })
    }
    if (path === '/recurring/summary') {
      const from = url.searchParams.get('from') as string
      const occurrence = forMonth(from.slice(0, 7))
      const state = occurrence ? stateOf(occurrence) : null
      const open = state === 'UPCOMING' || state === 'DUE' || state === 'OVERDUE'
      return ok({
        scope: 'MONTH_ALL',
        period: from.slice(0, 7),
        today: today(),
        groups: occurrence
          ? [
              {
                direction: 'EXPENSE',
                currency: 'BRL',
                ...group(open ? occurrence.amount : '0.00', open ? 1 : 0),
              },
            ]
          : [],
      })
    }

    const undo = /^\/recurring\/matches\/([^/]+)\/undo$/.exec(path)
    if (undo) {
      const occurrence = occurrences.get((undo[1] as string).replace('match-', ''))
      if (!occurrence) return { status: 404, body: { code: 'NOT_FOUND' } }
      record('MATCH_UNDONE', occurrence, matches.get(occurrence.id))
      matches.delete(occurrence.id)
      occurrence.state = 'UPCOMING'
      occurrence.version += 1
      return ok({
        matchId: undo[1],
        matchVersion: 2,
        matchState: 'UNDONE',
        occurrence: view(occurrence),
        impact: impact(occurrence, true),
        returnsToAgenda: true,
      })
    }

    const target = /^\/recurring\/occurrences\/([^/]+)(?:\/(\w+))?$/.exec(path)
    const occurrence = target ? occurrences.get(target[1] as string) : undefined
    if (!target || !occurrence) return { status: 404, body: { code: 'NOT_FOUND' } }
    const month = occurrence.expectedOn.slice(0, 7)
    const matched = matches.get(occurrence.id)
    switch (target[2]) {
      case undefined:
        return ok({
          occurrence: view(occurrence),
          match: matched
            ? { matchId: `match-${occurrence.id}`, version: 1, transactionId: matched }
            : null,
          transaction: matched ? transaction(matched, month) : null,
          returnsToAgendaOnUndo: true,
          extract: {
            origin: 'MANUAL',
            lastUpdatedAt: null,
            updateFailed: false,
            partialCoverage: false,
          },
          decisions: history.filter((entry) => entry.occurrenceId === occurrence.id).map(entryView),
        })
      case 'candidates':
        return ok({
          items: TRANSACTIONS.filter((item) => !ignored.has(item.id)).map((item) => ({
            transaction: transaction(item.id, month),
            reasons: [],
            divergences: ['AMOUNT_DIFFERS'],
          })),
          nextCursor: null,
          from: `${month}-02`,
          to: `${month}-08`,
          extract: null,
        })
      case 'preview':
        return ok({
          mode: input.mode,
          occurrence: view(occurrence),
          transaction: transaction(input.transactionId, month),
          impact: impact(occurrence, false),
          reviewToken: `review-${input.transactionId}`,
        })
      case 'matches':
        matches.set(occurrence.id, input.transactionId)
        occurrence.state = 'MATCHED'
        occurrence.version += 1
        record('MATCH_CONFIRMED', occurrence, input.transactionId)
        return {
          status: 201,
          body: {
            match: {
              matchId: `match-${occurrence.id}`,
              version: 1,
              transactionId: input.transactionId,
            },
            occurrence: view(occurrence),
            transaction: transaction(input.transactionId, month),
            impact: impact(occurrence, false),
          },
        }
      case 'ignore':
        ignored.add(input.transactionId)
        record('SUGGESTION_IGNORED', occurrence, input.transactionId)
        return ok({
          occurrence: view(occurrence),
          transactionId: input.transactionId,
          state: 'IGNORED',
        })
      case 'decision': {
        const skip = String(input.action) === 'SKIP'
        occurrence.state = skip ? 'SKIPPED' : 'UPCOMING'
        occurrence.version += 1
        record(skip ? 'SKIPPED' : 'REOPENED', occurrence)
        return ok({
          occurrence: view(occurrence),
          impact: impact(occurrence, !skip),
          returnsToAgenda: !skip,
        })
      }
      default:
        return { status: 404, body: { code: 'NOT_FOUND' } }
    }
  }

  return {
    handle,
    /** Começa sem nenhuma regra, para o percurso do primeiro cadastro. */
    reset() {
      created = false
      occurrences.clear()
    },
  }
}
