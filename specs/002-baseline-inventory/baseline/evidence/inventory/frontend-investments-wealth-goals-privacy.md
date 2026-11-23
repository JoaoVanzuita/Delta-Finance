# Inventário — frontend: investimentos, patrimônio, metas e privacidade

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-008; US1 AC1

## `investments`

| Item | Caminho | Observação |
| --- | --- | --- |
| Página | `features/investments/pages/InvestmentsPage.tsx` | Dashboard de investimentos |
| Componentes | `InvestmentSummary`, `InvestmentAllocation`, `InvestmentHoldings`, `InvestmentHoldingDrawer`, `InvestmentClassDrawer`, `HoldingSettingsForm`, `InvestmentIncomeSection`, `InvestmentIncomeForm`, `InvestmentIncomeChart`, `InvestmentContributionsSection`, `InvestmentCoverage`, `InvestmentHistorySection` | Resumo, alocação, posições, classe, renda, aportes, cobertura e histórico |
| Regras | `format.ts`, `labels.ts`, `visuals.ts` | Rótulos, cores e formatação |
| Query keys | `investments`, `investmentOverview`, `investmentHoldings*`, `investmentIncome`, `investmentHistoryRange`, `investmentContributions` | — |
| API | `lib/api/domains/investments.ts` | overview, holdings, holding, sources, income, contributions, comandos de custo/classe, histórico |
| Rotas | `/investments` | — |
| Testes | `__tests__/InvestmentsDashboard.test.tsx`, `InvestmentIncome.test.tsx`, `NoAdvice.test.tsx`, `visuals.test.ts` | — |
| E2E | `e2e/investments.spec.ts` | — |

Status: `implemented`. `NoAdvice.test.tsx` garante ausência de recomendação de
investimento.

## `wealth`

| Item | Caminho | Observação |
| --- | --- | --- |
| Página | `features/wealth/pages/WealthPage.tsx` | Patrimônio |
| Componentes | `WealthComposition`, `WealthHistorySection`, `WealthSnapshotDrawer`, `ManualItemForm` | Composição, histórico, detalhe de snapshot, item manual |
| Regras | `format.ts` | Formatação |
| Query keys | `wealth`, `wealthOverview`, `wealthHistoryRange`, `wealthSnapshot`, `wealthManualItems` | — |
| API | `lib/api/domains/wealth.ts` | overview, histórico, snapshot, itens manuais |
| Rotas | `/wealth` | — |
| Testes | `__tests__/WealthOverview.test.tsx`; `e2e/wealth.spec.ts` | — |

Status: `implemented`. Não calcula rentabilidade/retorno (consistente com a
spec base).

## `goals`

| Item | Caminho | Observação |
| --- | --- | --- |
| Página | `features/goals/pages/GoalsPage.tsx` | Metas |
| Componentes | `GoalDetailDrawer`, `GoalForm` | Detalhe e formulário |
| Regras | `format.ts` | Formatação |
| Query keys | `goals`, `goalProgress`, `goalInvestmentSources`, `goalManualSources`, `accounts` | — |
| API | `lib/api/domains/goals.ts` | CRUD, status, progresso paginado |
| Rotas | `/goals` | — |
| Testes | `__tests__/GoalProgress.test.tsx`; `e2e/goals.spec.ts` | — |

Status: `implemented`.

## `privacy`

| Item | Caminho | Observação |
| --- | --- | --- |
| Página | `features/privacy/pages/PrivacySettingsPage.tsx` | Exportação, exclusão, desconexão |
| API | `features/privacy/api.ts` + `lib/api/domains/integrations.ts` | `exportData`, `deleteAccount`, `disconnect` |
| Query keys | `integration` | — |
| Endpoints | `GET /me/export`, `POST /me/delete`, `DELETE /integrations/pluggy` | — |
| Rotas | `/settings/privacy` | — |
| Testes | `__tests__/PrivacySettings.test.tsx`; `e2e/privacy.spec.ts` | — |

Status: `implemented`. Diálogos exigem confirmação por senha.

## Observações

- Todas as áreas usam `invalidation.ts` para atualizar Dashboard após mutação.
- Nenhuma dessas áreas implementa orçamento, recorrência ou forecasting de
  gastos; `investmentHistory`/`wealth history` são séries históricas, não
  projeção.
- Nenhum dado real é usado nos testes de frontend.
