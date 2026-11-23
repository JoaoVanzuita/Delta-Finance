# Validação de reuso — cinco perguntas de F01–F09

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: consulta ao pacote de baseline — `observed`
**Referências**: SC-010; T072

Cada resposta abaixo usa apenas artefatos versionados desta baseline. Os links
são relativos a `specs/002-baseline-inventory/baseline/`.

## 1. Onde está o metadado de atualização?

**Resposta**: há quatro camadas de timestamp, com significados distintos:

| Metadado | Onde | Semântica |
| --- | --- | --- |
| `FinancialAccount.lastSyncAt` (`financial_account.last_sync_at`) | `accounts/domain/FinancialAccount.java:63`; `AccountView.lastSyncAt` | Última importação da conta |
| `PluggyConnection.lastSyncAt` (`pluggy_connection.last_sync_at`) | `connections/domain/PluggyConnection.java:56`; `ConnectionView.lastSyncAt` | Último sync bem-sucedido da conexão |
| `PluggyIntegration.lastSyncAttemptAt` / `lastSuccessfulSyncAt` | OpenAPI (`Integration` schema) | Tentativa e sucesso no nível da integração |
| `ProviderInvestmentSync.lastSyncedAt` (`provider_investment_sync.last_synced_at`) | `V006`; `InvestmentQueryService` | Última leitura de investimentos por conexão |

O Dashboard não usa um timestamp global: a “última sincronização relevante” é a
mais recente bem-sucedida entre as conexões do filtro (`FR-095`,
`ReportingService`). O histórico por tentativa está em `sync_run` e é exposto por
`GET /api/v1/sync/status` e `GET /api/v1/sync/runs`.

**Entradas**: [`INV-004`](../baseline-feature-inventory.md#inv-004--módulo-accounts-contas-manuaisimportadas-cartões-e-saldos-reservados),
[`INV-007`](../baseline-feature-inventory.md#inv-007--módulo-connections-conexões-fila-durável-e-sync),
[`INV-008`](../baseline-feature-inventory.md#inv-008--módulo-integrations-credenciais-pluggy-cache-rate-limit-e-cliente-http),
[`FLOW-SYNC-CONNECTION`](../baseline-flows.md#flow-sync-connection).

**Cuidado**: não use `lastUpdatedAt` do provedor como “última atualização
bancária” sem confirmar a semântica (roadmap `INV-03`, registrado em
[`INV-044`](../baseline-feature-inventory.md#inv-044--roadmap-estratégico-e-guia-operacional-speckit)).

## 2. Como a fatura é recalculada?

**Resposta**: o recálculo real é `InvoiceBalanceService.recalculateCard(userId,
cardAccountId)`. Ele:

1. ordena as faturas por vencimento;
2. soma itens ativos sem duplicar espelhos;
3. usa `max(pagamentos locais, evidência oficial da Bill)`;
4. aplica crédito acumulado à primeira fatura não paga;
5. grava `total`, `payments_total`, `outstanding`, `applied_credit` e status
   cifrados; fatura `PAID` não reabre;
6. atualiza `card_profile.credit_balance_enc`.

Gatilhos: chamadas síncronas de `InvoiceGenerationService`,
`InvoiceItemService`, `InvoicePaymentService`, `InvoiceReconciliationService`,
`InvoiceMirrorListener`, `ProviderBillImportService`, reparos e o lote
`RecalculationBatch` → `CardRecalculationRequestedEvent` →
`CardRecalculationListener`.

O job `RECALCULATE_INVOICE` **não** executa nada: não é enfileirado e
`SyncJobService.process` retorna `true`.

**Entradas**: [`FLOW-RECALCULATE-INVOICE`](../baseline-flows.md#flow-recalculate-invoice),
[`INV-009`](../baseline-feature-inventory.md#inv-009--módulo-invoices-ciclo-itens-pagamentos-bills-e-recálculo-de-fatura),
[`INV-FIN-011`](../baseline-invariants.md#matriz),
[`INV-FIN-012`](../baseline-invariants.md#matriz),
[`evidence/flows/recalculate-invoice.md`](./flows/recalculate-invoice.md).

## 3. Existe orçamento?

**Resposta**: **não** como feature de usuário. A busca cobriu backend, testes,
frontend, E2E, harness visual, OpenAPI, migrations, CI, docs e configuração.
Única ocorrência é “orçamento de consultas” (`QueryBudgetIT`), qualidade de
leitura, não orçamento financeiro.

Não há tabela, coluna, endpoint, rota, query key, tela ou teste de orçamento.
Conclusão: `not_found` (não é `uncertain`).

**Entradas**: [`INV-045`](../baseline-feature-inventory.md#inv-045--orçamento-financeiro-do-usuário),
[`search-conclusion.md`](./inventory/search-conclusion.md),
[`search-budget-recurrence.md`](./inventory/search-budget-recurrence.md).

## 4. Como a busca lida com descrições/valores criptografados?

**Resposta**: a busca textual atual é **local no navegador**, sobre as
transações já carregadas e decifradas pela API. `TransactionsPage` normaliza o
termo e filtra `description`, categoria, conta e tipo no cliente
(`client/src/features/transactions/pages/TransactionsPage.tsx:79-87`). Não há
`q` no `GET /transactions` nem coluna de texto puro para busca.

A faixa de valor é filtrada no servidor em `TransactionQueryService`: como
`amount_effective` é cifrado, o serviço decifra e varre páginas em blocos para
manter `hasMore`/`nextCursor` corretos — não cria índice em claro.

Uma busca global/sever-side sobre descrições cifradas **não existe** e exige
decisão futura (roadmap `INV-05`): qualquer índice HMAC/trigram deve evitar
coluna em texto puro.

**Entradas**: [`INV-005`](../baseline-feature-inventory.md#inv-005--módulo-transactions-importação-consulta-correção-e-lançamento-manual),
[`INV-031`](../baseline-feature-inventory.md#inv-031--api-contrato-openapi-31-com-64-paths-e-87-operações),
[`INV-FIN-025`](../baseline-invariants.md#matriz),
[`INV-044`](../baseline-feature-inventory.md#inv-044--roadmap-estratégico-e-guia-operacional-speckit)
(`INV-05`).

## 5. Qual teste cobre transferências?

**Resposta**: três suítes, com papéis distintos:

| Teste | O que cobre |
| --- | --- |
| `server/src/test/java/com/deltafinance/integration/TransferCategoryIT.java` | Transferência entre contas próprias e transferência externa; categorias `TRANSFER` não compõem receita/despesa; entrada/saída externa seguem a direção |
| `server/src/test/java/com/deltafinance/integration/ManualEntriesIT.java` | Criação de transferência manual com duas pernas vinculadas |
| `server/src/test/java/com/deltafinance/integration/InternalMatchIT.java` | Sugestão, confirmação e rejeição de movimento interno; critérios determinísticos |

`TransferCategoryIT` é a regressão principal para a invariante
`INV-FIN-003`; `ManualEntriesIT` cobre o FR-064.

**Entradas**: [`INV-049`](../baseline-feature-inventory.md#inv-049--transferência-entre-contas-do-próprio-titular),
[`INV-010`](../baseline-feature-inventory.md#inv-010--módulo-reconciliation-movimentos-internos-e-transferências),
[`INV-FIN-003`](../baseline-invariants.md#matriz).

## Conclusão

As cinco perguntas foram respondidas apenas com o pacote, citando entrada,
arquivo/teste e invariante. Nenhuma exigiu reabrir a auditoria integral ou
acessar dados reais. SC-010 atendido.
