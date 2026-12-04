# Entrega · E01 — Proventos de conta de investimento

Verificação de 04/12/2026, antes do commit.

## Gates

| Gate | Resultado |
| --- | --- |
| `./mvnw -o clean verify` | OK: 277 unitários, 543 de integração (1 ignorado), SpotBugs 0 |
| `typecheck`, `lint`, `test`, `build` | OK: 566 testes; 3 avisos de lint, 0 erros |
| `format:check` | OK |
| Playwright (suíte inteira) | OK: 207 |
| `openapi:check` | OK com as mudanças no índice do git |

## Superfície e privacidade (T037)

- `ContractSurfaceIT`: nenhuma rota nova. `SecretHandlingIT` e `ModuleBoundaryTest` verdes.
- Nenhum `log.` nas classes novas ou alteradas de `investments`.
- Sem mudança em `db/migration`, `PluggySyncService`, `SyncScheduler`, `connections/` ou `reporting/`.

## Checklist de review (T042)

`/investments/income`, `/overview`, `/holdings` e telas alteradas.

| Item | Resultado |
| --- | --- |
| Titular pela sessão, consultas escopadas, 404 para recurso alheio | OK (`InvestmentBankIncomeIT`, `IsolationIT`) |
| `BigDecimal`, somente BRL, GET sem escrita, `ProblemDetail` | OK |
| OpenAPI e `schema.d.ts` | Sincronizados |
| Migração e cifragem nova | Não se aplica |
| `queryKey`, loading, erro e estado vazio | OK |
| Datas e moeda por `lib/format` | OK, exceto `formatDayMonth` (dia/mês), em `features/investments/format.ts` |
| Dinheiro sem cálculo em `Number` | OK; a tela deixou de somar por ativo |
| Orçamento de consultas e N+1 | OK (`QueryBudgetIT`; sem consulta por item) |
| Não carregar histórico inteiro em memória | **Não atende**: a deduplicação lê todos os créditos elegíveis do titular (ADR-0015) |
| Segredos e valores fora de log | OK |

## Desvios

- Testes previstos para `InvestmentIncomeIT`, `InvestmentDashboardIT` e `IsolationIT` (T012, T022, T036) ficaram em `InvestmentBankIncomeIT`.
- Tempo com 1.000 créditos acima do limite de 2× de T023.
- Verificação na instalação real (T041) não executada.
