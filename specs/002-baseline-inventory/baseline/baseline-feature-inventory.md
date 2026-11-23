# Baseline — Inventário de capacidades

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Branch**: `chore/roadmap-f00-baseline`
**Data**: `2026-11-22`
**Referências**: FR-003–FR-010, FR-030; US1 AC1–US1 AC4

## Metodologia

1. Leitura estática de `server/src/main/java`, `server/src/test/java`,
   `server/src/main/resources/db/migration`, `client/src`, `client/e2e`,
   `client/screenshots`, `specs/001-finance`, `.github/workflows`, `docs` e
   configuração.
2. Mapeamento de cada operação OpenAPI (64 paths / 87 operações) para controller e
   domínio.
3. Busca dirigida por orçamento/recorrência/forecasting em PT/EN.
4. Classificação com a taxonomia de `spec.md` e evidência de
   [`evidence/templates.md`](./evidence/templates.md).
5. Consolidação nesta página e em [`inventory.json`](./inventory.json).

## Resumo por status

| Status | Entradas | Significado |
| --- | --- | --- |
| `implemented` | 46 | Fluxo identificável com evidência |
| `partial` | 0 | Camadas/fluxo incompletos ou sem teste |
| `not_found` | 5 | Ausência comprovada por busca |
| `uncertain` | 0 | Evidência insuficiente |
| **Total** | 51 | — |

## Referências cruzadas

| Artefato | Relação |
| --- | --- |
| [`baseline-flows.md`](./baseline-flows.md) | `INV-007`/`INV-009` sustentam `SYNC_CONNECTION`, `RECONCILE` e `RECALCULATE_INVOICE` |
| [`baseline-invariants.md`](./baseline-invariants.md) | Invariantes mapeadas para `INV-005`, `INV-009`, `INV-010`, `INV-011` |
| [`baseline-visual.md`](./baseline-visual.md) | `INV-017`–`INV-030` e `INV-051` são as rotas capturadas |
| [`baseline-qa.md`](./baseline-qa.md) | `INV-034`–`INV-040` são as suítes e workflows executados/inventariados |
| [`baseline-guardrails.md`](./baseline-guardrails.md) | Guardrails G1–G10 citam estas entradas |

## Log de busca

Ver [`evidence/inventory/search-budget-recurrence.md`](./evidence/inventory/search-budget-recurrence.md)
e a conclusão em [`evidence/inventory/search-conclusion.md`](./evidence/inventory/search-conclusion.md).
Resultado: orçamento, recorrência, lançamentos programados, compromissos e
forecasting de gastos são `not_found` como feature de usuário.

## Entradas


### INV-001 — Módulo auth: cadastro, login, sessão, senha e reset assistido

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/auth/` — Entidades, controller, serviços e domínio de autenticação
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/AuthSessionIT.java` — Sessão, login, logout e troca de senha
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/unit/auth/PasswordPolicyTest.java` — Política de senha
- **Observações**: Fluxo identificável em código e testes; 6 operações de API.

### INV-002 — Módulo security: sessão, CSRF, idempotência, headers e IP

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/security/` — Configuração e filtros de segurança
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/SecurityHeadersIT.java` — Headers e respostas de segurança
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/IdempotencyIT.java` — Replay idempotente
- **Observações**: Sem entidade própria; evidência de comportamento em testes de integração.

### INV-003 — Módulo shared: criptografia, auditoria, dinheiro, erros e sync

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/shared/` — CryptoService, KeyRing, AuditService, Money, erros, RecalculationBatch
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/unit/crypto/CryptoServiceTest.java` — AES-GCM e contexto
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/KeyRotationIT.java` — Rotação de chave
- **Observações**: Fundações transversais; sem controller de domínio próprio.

### INV-004 — Módulo accounts: contas manuais/importadas, cartões e saldos reservados

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/accounts/` — FinancialAccount, CardProfile, ReservedBalance e serviços
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/AccountLifecycleIT.java` — Ciclo de vida de conta
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/ReservedBalanceIT.java` — Saldos reservados
- **Observações**: 12 endpoints; portas evitam dependência circular com connections.

### INV-005 — Módulo transactions: importação, consulta, correção e lançamento manual

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/transactions/` — Transaction, TransactionCorrection, ExternalIdentityHistory
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/ImportIntegrityIT.java` — Integridade de importação
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/TransactionCorrectionIT.java` — Correção e histórico external identity
- **Observações**: Deduplicação por ExternalIdentityHistory; idempotência HTTP nas mutações.

### INV-006 — Módulo categories: CRUD, taxonomia e consolidação

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/categories/` — Category, CategoryService, CategoryTaxonomy
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/unit/categories/CategoryTaxonomyTest.java` — Mapeamento de categorias
  - `EV-003` (migration, `observed`) — `server/src/main/resources/db/migration/V018__category_predefined_key_unique.sql` — Unicidade de chave predefinida
- **Observações**: Categorias padrão versionadas e desativação com reassociação.

### INV-007 — Módulo connections: conexões, fila durável e sync

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/connections/application/SyncJobService.java` — Claim atômico, retry, watchdog e órfãos
  - `EV-002` (file, `observed`) — `server/src/main/java/com/deltafinance/connections/application/SyncScheduler.java` — Agendamento diário e reconciliação mensal
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/SyncJobIT.java` — Fila e estados de sync
- **Observações**: Fila em banco; scheduler com jitter; fluxo detalhado em baseline-flows.

### INV-008 — Módulo integrations: credenciais Pluggy, cache, rate limit e cliente HTTP

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/integrations/` — PluggyIntegration, IntegrationService, clients
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/api/IntegrationApiTest.java` — Contrato de integração
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/unit/integrations/PluggyDataClientTest.java` — Cliente HTTP com MockWebServer
- **Observações**: Nenhuma chamada real à Pluggy em teste.

### INV-009 — Módulo invoices: ciclo, itens, pagamentos, Bills e recálculo de fatura

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/invoices/application/InvoiceBalanceService.java` — Recálculo de total, crédito e status
  - `EV-002` (file, `observed`) — `server/src/main/java/com/deltafinance/invoices/application/InvoiceGenerationService.java` — Ciclo e geração de fatura
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/InvoiceIT.java` — 29 testes de fatura/pagamento
- **Observações**: RECALCULATE_INVOICE (job) é vestigial; recálculo real ocorre em InvoiceBalanceService.

### INV-010 — Módulo reconciliation: movimentos internos e transferências

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/reconciliation/` — InternalMatchService e decisão
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/InternalMatchIT.java` — Sugestão, confirmação e rejeição
- **Observações**: Sugestões geradas ao fim do sync; porta para transactions.

### INV-011 — Módulo reporting: dashboard, relatórios e drill-down

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/reporting/` — ReportingService, DrillDownService, ReportEntryAssembler
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/DashboardIT.java` — Resumo, categorias, série e entradas
- **Observações**: Sem entidade própria; leitura síncrona de transactions/invoices.

### INV-012 — Módulo investments: importação, posições, renda e aportes

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/investments/` — ProviderInvestment, Income e serviços
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/InvestmentImportIT.java` — Importação de investimentos
- **Observações**: Sem recomendação de investimento.

### INV-013 — Módulo wealth: patrimônio, snapshots e itens manuais

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/wealth/` — WealthService, WealthSnapshotService e jobs
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/WealthSnapshotIT.java` — Captura e histórico
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/RetentionJobIT.java` — Retenção
- **Observações**: Snapshot não calcula rentabilidade/retorno.

### INV-014 — Módulo goals: metas, alocações e progresso

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/goals/` — FinancialGoal, GoalAllocation, GoalProgressService
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/GoalsIT.java` — CRUD, status e progresso
- **Observações**: Progresso avaliado no backend.

### INV-015 — Módulo privacy: exportação, exclusão, desconexão e retenção

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/privacy/` — ExportService, AccountDeletionService, RetentionJob
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/ExportIT.java` — Exportação em ZIP
  - `EV-003` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/RetentionJobIT.java` — Retenção de dados
- **Observações**: Opera sobre tabelas de outros módulos; sem entidade própria.

### INV-016 — Módulo maintenance: runners de backfill e reparo

- **Grupo**: `backend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/maintenance/` — 8 runners de manutenção
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/CardPendingReconciliationIT.java` — Backfill de cartão pendente
- **Observações**: Operações administrativas, não feature de usuário.

### INV-017 — Frontend: rotas, layouts, navegação e proteção de sessão

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/app/router.tsx` — 24 rotas e 19 chunks lazy
  - `EV-002` (test, `observed`) — `client/src/app/__tests__/layouts.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-018 — Frontend auth: login, cadastro, sessão e conta

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/auth/` — Login, cadastro, sessão e conta
  - `EV-002` (test, `observed`) — `client/src/features/auth/__tests__/AuthFlow.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-019 — Frontend accounts: lista, detalhe e conta manual

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/accounts/` — Lista, detalhe e conta manual
  - `EV-002` (test, `observed`) — `client/src/features/accounts/__tests__/AccountsPage.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-020 — Frontend cards: lista e detalhe de cartão

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/cards/` — Lista e detalhe de cartão
  - `EV-002` (test, `observed`) — `client/src/features/cards/__tests__/CardsPage.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-021 — Frontend invoices: lista, detalhe, itens, pagamento e conciliação

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/invoices/` — Lista, detalhe, itens e pagamento
  - `EV-002` (test, `observed`) — `client/src/features/invoices/__tests__/InvoiceDetail.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-022 — Frontend transactions: lista, filtros, detalhe, correção e entrada manual

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/transactions/` — Lista, filtros, correção e entrada manual
  - `EV-002` (test, `observed`) — `client/src/features/transactions/__tests__/Transactions.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-023 — Frontend dashboard: resumo, gráficos, filtros e drill-down

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/dashboard/` — Resumo, gráficos e drill-down
  - `EV-002` (test, `observed`) — `client/src/features/dashboard/__tests__/Dashboard.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-024 — Frontend reconciliation: movimentos internos

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/reconciliation/` — Movimentos internos
  - `EV-002` (test, `observed`) — `client/src/features/reconciliation/__tests__/ReconciliationPage.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-025 — Frontend investments: overview, posições, renda e aportes

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/investments/` — Overview, posições e renda
  - `EV-002` (test, `observed`) — `client/src/features/investments/__tests__/InvestmentsDashboard.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-026 — Frontend wealth: composição, histórico e itens manuais

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/wealth/` — Composição e histórico
  - `EV-002` (test, `observed`) — `client/src/features/wealth/__tests__/WealthOverview.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-027 — Frontend goals: metas e progresso

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/goals/` — Metas e progresso
  - `EV-002` (test, `observed`) — `client/src/features/goals/__tests__/GoalProgress.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-028 — Frontend privacy: exportação, exclusão e desconexão

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/privacy/` — Exportação e exclusão
  - `EV-002` (test, `observed`) — `client/src/features/privacy/__tests__/PrivacySettings.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-029 — Frontend settings: shell e preferências

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/settings/` — Shell e preferências
  - `EV-002` (test, `observed`) — `client/src/features/settings/__tests__/Preferences.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-030 — Frontend integration: credenciais, conexões e status de sync

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/integration/` — Credenciais, conexões e sync
  - `EV-002` (test, `observed`) — `client/src/features/integration/__tests__/ConnectionsList.test.tsx` — Teste de componente da área
- **Observações**: Rota e componentes observados; query keys e chamadas mapeadas no inventário de evidência.

### INV-031 — API: contrato OpenAPI 3.1 com 64 paths e 87 operações

- **Grupo**: `api`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (api, `observed`) — `specs/001-finance/contracts/openapi.yaml` — OpenAPI 3.1.0, Delta Finance API 1.0.0
  - `EV-002` (file, `observed`) — `server/src/main/java/com/deltafinance/` — 21 controllers com 87 handlers sob /api/v1
- **Observações**: Cada operação mapeada em openapi.md; nenhuma lacuna de implementação.

### INV-032 — API: contrato gerado do frontend e cliente tipado

- **Grupo**: `api`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/lib/api/schema.d.ts` — Tipos gerados por openapi-typescript (5 150 linhas)
  - `EV-002` (file, `observed`) — `client/src/lib/api/client.ts` — Cliente com CSRF, idempotência e Problem Details
- **Observações**: npm run openapi:check falha se o arquivo gerado divergir.

### INV-033 — Migrations Flyway V001–V019

- **Grupo**: `migrations`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (migration, `observed`) — `server/src/main/resources/db/migration/` — 19 migrations; V001 consolida 26 tabelas
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/MigrationIT.java` — Migração em banco vazio e snapshot
- **Observações**: README diz próxima=V019, mas V019 existe; próxima livre é V020.

### INV-034 — Testes backend: 81 arquivos, 347 @Test + 8 @ArchTest

- **Grupo**: `tests`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (test, `observed`) — `server/src/test/java/com/deltafinance/` — Suítes unit, api, security, architecture e integration
  - `EV-002` (run, `observed`) — `cd server && ./mvnw verify` — Execução registrada em qa/backend.md
- **Observações**: Detalhamento em tests-backend.md; 355 testes executados (347 `@Test` + 8 ArchUnit).

### INV-035 — Testes frontend: 43 arquivos e 197 declarações

- **Grupo**: `tests`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (test, `observed`) — `client/src/**/__tests__` — Vitest + Testing Library + axe
  - `EV-002` (run, `observed`) — `cd client && npm run verify` — Execução registrada em qa/frontend.md
- **Observações**: Detalhamento em tests-frontend.md.

### INV-036 — Testes E2E Playwright: 15 specs e 27 rotas de auditoria

- **Grupo**: `tests`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (test, `observed`) — `client/e2e/` — 15 specs Playwright
  - `EV-002` (test, `observed`) — `client/e2e/auditRoutes.ts` — 27 rotas de auditoria
- **Observações**: Cobre a11y, responsividade, isolamento e fluxos financeiros.

### INV-037 — Harness visual determinístico com fixtures sintéticas

- **Grupo**: `tests`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (test, `observed`) — `client/screenshots/captures.ts` — 59 entradas e 230 variantes planejadas
  - `EV-002` (test, `observed`) — `client/screenshots/db.ts` — Fixtures sintéticas com datas fixas
  - `EV-003` (test, `observed`) — `client/screenshots/mockApi.ts` — API mockada
- **Observações**: Reutilizado pela baseline visual; nenhum dado real.

### INV-038 — CI: workflow principal (versões, backend, frontend, Compose)

- **Grupo**: `ci`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (ci, `observed`) — `.github/workflows/ci.yml` — 4 jobs; ubuntu-latest; permissão contents:read
- **Observações**: CI-only para gitleaks/trivy/actionlint; execução local equivalente parcial.

### INV-039 — CI: workflow de segurança (gitleaks, Trivy fs e imagens)

- **Grupo**: `ci`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (ci, `observed`) — `.github/workflows/security.yml` — 3 jobs; schedule semanal
- **Observações**: Ferramentas ausentes localmente; verificações CI-only.

### INV-040 — CI: workflow de release (tag v*, imagens GHCR e kit)

- **Grupo**: `ci`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (ci, `observed`) — `.github/workflows/release.yml` — 7 jobs; contents:write e packages:write
- **Observações**: Só executa em tag; não reproduzível localmente sem simulação.

### INV-041 — Documentação de arquitetura, operação, segurança e acessibilidade

- **Grupo**: `docs`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (doc, `observed`) — `docs/arquitetura-distribuicao-delta-finance-simplificada.md` — Arquitetura de distribuição (774 linhas)
  - `EV-002` (doc, `observed`) — `docs/operations.md` — Operação e sync (486 linhas)
  - `EV-003` (doc, `observed`) — `docs/security.md` — Sessão, criptografia e segredos
  - `EV-004` (doc, `observed`) — `docs/accessibility.md` — Critérios WCAG
- **Observações**: Contém divergências registradas (TLS em implementação vs código).

### INV-042 — Documentação de features, telas, checklists e runbooks

- **Grupo**: `docs`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (doc, `observed`) — `docs/features.md` — Funcionalidades implementadas (630 linhas)
  - `EV-002` (doc, `observed`) — `docs/screens.md` — Telas e estados (656 linhas)
  - `EV-003` (doc, `observed`) — `docs/runbooks/` — 12 runbooks (1 126 linhas)
- **Observações**: Boa cobertura descritiva; não substitui evidência de código.

### INV-043 — Arquivos de ADR referenciados em documentos e código

- **Grupo**: `docs`
- **Status**: `not_found`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (doc, `observed`) — `docs/` — Nenhum diretório docs/adr
  - `EV-002` (file, `observed`) — `server/src/main/java/com/deltafinance/connections/application/SyncJobService.java` — Cita ADR-0004
  - `EV-003` (doc, `observed`) — `docs/operations.md` — Cita ADR-0004 e ADR-0005
- **Observações**: ADRs referenciados não existem no repositório; lacuna documental.
- **Busca**: 15 termos, 10 superfícies; conclusão: Busca conclusiva nas dez superfícies; nenhuma feature de usuário.

### INV-044 — Roadmap estratégico e guia operacional Speckit

- **Grupo**: `docs`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (doc, `observed`) — `docs/roadmap/plano-implementacao-delta-finance.md` — Snapshot do roadmap (184 linhas)
  - `EV-002` (doc, `observed`) — `docs/roadmap/guia-speckit-delta-finance.md` — Guia F00–F09 (2 408 linhas)
- **Observações**: Roadmap incompleto; guia complementa a F00.

### INV-045 — Orçamento financeiro do usuário

- **Grupo**: `cross-cutting`
- **Status**: `not_found`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/test/java/com/deltafinance/integration/QueryBudgetIT.java` — Apenas orçamento de consultas
  - `EV-002` (doc, `observed`) — `docs/review-checklist.md` — Referência a orçamento de query
- **Observações**: Nenhuma entidade, tabela, endpoint, rota, tela ou teste de orçamento financeiro.
- **Busca**: 15 termos, 10 superfícies; conclusão: Busca conclusiva nas dez superfícies; nenhuma feature de usuário.

### INV-046 — Recorrência de receitas/despesas

- **Grupo**: `cross-cutting`
- **Status**: `not_found`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/categories/application/CategoryTaxonomy.java` — 'non-recurring income' é rótulo de categoria
  - `EV-002` (file, `observed`) — `client/screenshots/db.ts` — 'Assinatura de streaming' é descrição fictícia
- **Observações**: Nenhuma tabela, campo, endpoint, rota ou query key de recorrência.
- **Busca**: 15 termos, 10 superfícies; conclusão: Busca conclusiva nas dez superfícies; nenhuma feature de usuário.

### INV-047 — Lançamentos programados e compromissos

- **Grupo**: `cross-cutting`
- **Status**: `not_found`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/connections/application/SyncScheduler.java` — @Scheduled é job interno
  - `EV-002` (file, `observed`) — `server/src/main/java/com/deltafinance/privacy/application/RetentionJob.java` — @Scheduled de retenção
- **Observações**: scheduled refere-se a infraestrutura; obrigação é total de fatura.
- **Busca**: 15 termos, 10 superfícies; conclusão: Busca conclusiva nas dez superfícies; nenhuma feature de usuário.

### INV-048 — Forecasting e projeção de gastos

- **Grupo**: `cross-cutting`
- **Status**: `not_found`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (migration, `observed`) — `server/src/main/resources/db/migration/V002__card_bill_forecast.sql` — billForecastDate do provedor
  - `EV-002` (file, `observed`) — `server/src/main/java/com/deltafinance/reporting/application/ReportingService.java` — Projeção de leitura ReportEntry
- **Observações**: forecast é previsão de fatura; não é projeção de gastos.
- **Busca**: 15 termos, 10 superfícies; conclusão: Busca conclusiva nas dez superfícies; nenhuma feature de usuário.

### INV-049 — Transferência entre contas do próprio titular

- **Grupo**: `cross-cutting`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `server/src/main/java/com/deltafinance/transactions/application/ManualTransactionService.java` — Cria duas pernas TRANSFER
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/TransferCategoryIT.java` — Transferências não compõem receita/despesa
  - `EV-003` (file, `observed`) — `server/src/main/java/com/deltafinance/reconciliation/application/InternalMatchService.java` — Sugestão de movimento interno
- **Observações**: Implementada como duas pernas e conciliação interna; não há tela dedicada.

### INV-050 — Isolamento por usuário e autorização

- **Grupo**: `cross-cutting`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/IsolationIT.java` — Dois usuários não veem dados um do outro
  - `EV-002` (test, `observed`) — `server/src/test/java/com/deltafinance/integration/FinalIsolationIT.java` — Isolamento final
  - `EV-003` (file, `observed`) — `server/src/main/java/com/deltafinance/security/SecurityConfig.java` — Autorização por sessão
- **Observações**: Todas as queries de repositório recebem userId.

### INV-051 — Frontend categories: lista, criação, edição, busca e desativação com identidade visual

- **Grupo**: `frontend`
- **Status**: `implemented`
- **Classe de evidência**: `observed`
- **Evidência**:
  - `EV-001` (file, `observed`) — `client/src/features/categories/pages/CategoriesPage.tsx` — Lista agrupada por tipo, busca local, criação, edição e desativação com reassociação
  - `EV-002` (file, `observed`) — `client/src/features/categories/CategoryIcon.tsx` — Ícone determinístico de categoria
  - `EV-003` (file, `observed`) — `client/src/features/categories/visuals.ts` — 12 slots determinísticos de ícone/cor
  - `EV-004` (test, `observed`) — `client/src/features/categories/__tests__/CategoriesPage.test.tsx` — Agrupamento, busca, desativação e WCAG 2.1 A/AA
  - `EV-005` (test, `observed`) — `client/src/features/categories/__tests__/visuals.test.ts` — Determinismo da identidade visual
- **Observações**: Rota `/categories`, query key `categories` e chamadas `categoriesApi` (GET/POST/PATCH/DELETE) mapeadas em [`evidence/inventory/frontend-categories.md`](./evidence/inventory/frontend-categories.md); identidade visual é apresentação determinística, sem migration.


## Lacunas abertas

1. `docs/adr/` ausente, apesar de ADR-0001/0004/0005 citados (INV-043).
2. README de migrations desatualizado (“próxima V019”, mas V019 existe).
3. Documento de arquitetura marca TLS como “em implementação”, mas o código usa
   `tls` como padrão e `lan-http` como compatibilidade.
4. `specs/001-finance/tasks.md` cita webhooks que não existem no schema atual.

Nenhuma lacuna foi corrigida na F00.
