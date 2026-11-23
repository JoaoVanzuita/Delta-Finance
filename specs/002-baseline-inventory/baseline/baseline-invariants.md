# Invariantes financeiras — matriz consolidada

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Referências**: FR-014, FR-015, FR-016; US3 AC1–US3 AC4
**Evidências detalhadas**: [`evidence/invariants/`](./evidence/invariants/)

## Resumo

| Status | Quantidade |
| --- | --- |
| `covered` | 25 |
| `partial` | 1 |
| `not_covered` | 0 |
| `uncertain` | 0 |
| **Total** | **26** |

A única invariante `partial` é `INV-FIN-005` (reembolso que chega antes da
compra não é revinculado). A lacuna é registrada como `RISK-001` e não foi
corrigida.

## Matriz

| ID | Enunciado (resumo) | Status | Evidência | Teste | Risco | Extensão |
| --- | --- | --- | --- | --- | --- | --- |
| `INV-FIN-001` | Decimal exato, valor assinado, tipo coerente, transferência fora de receita/despesa | `covered` | `shared/money/Money.java`; `Transaction` | `MoneyTest`, `MoneyJsonModuleTest`, `FinalFinancialRulesIT` | Novo tipo/campo quebra sinal | `shared/money`, `TransactionType` |
| `INV-FIN-002` | Compra no cartão conta uma vez; pagamento não reconta | `covered` | `InvoiceBalanceService`, `InvoiceGenerationService` | `InvoiceIT.compraEPagamentoNaoDuplicamDespesas` | Dupla contagem | `InvoiceBalanceService` |
| `INV-FIN-003` | Transferência/pagamento de fatura não são receita/despesa; duas pernas | `covered` | `ManualTransactionService`, `InternalMatchService` | `TransferCategoryIT`, `ManualEntriesIT`, `InternalMatchIT` | Transferência genérica tratada como interna | `InternalMatchService` |
| `INV-FIN-004` | Total = soma do drill-down | `covered` | `ReportingService`, `DrillDownService` | `FinalInvoiceIT.resumoCategoriasSerieEEntriesUsamAMesmaProjecao`, `DashboardIT` | Filtro divergente | `ReportingService` |
| `INV-FIN-005` | Reembolso vinculado reduz uma vez; parcial; sem despesa negativa | `partial` | `RefundMatcher`, `InvoiceMirrorListener`, `ReportEntryAssembler` | `InvoiceIT.estornoAutomatico...`, `FinalInvoiceIT.filtroQueIsolaReducao...` | `RISK-001`: reembolso antes da compra não revincula | `RefundMatcher` |
| `INV-FIN-006` | Pendente fora dos totais; vira POSTED no mesmo registro | `covered` | `TransactionImportService`, `ReportingService` | `InvoiceIT.transacaoPendente...`, `SyncRecoveryIT.pendingViraPosted...` | Duplicar ao efetivar | `TransactionImportService` |
| `INV-FIN-007` | Correção do usuário prevalece e preserva original | `covered` | `TransactionCorrectionService`, `ImportTransactionRules` | `TransactionCorrectionIT`, `ImportIntegrityIT` | Sync sobrescrever correção | `TransactionCorrectionService` |
| `INV-FIN-008` | Sync não duplica compra nem remove correção | `covered` | `TransactionImportService`, `external_identity_history` | `ImportIntegrityIT`, `SyncRecoveryIT`, `ItemIdChangeIT` | Reprocessar duplicar | `TransactionImportService` |
| `INV-FIN-009` | Estados explícitos de fatura | `covered` | `InvoiceStatus`, `InvoiceBalanceService` | `InvoiceIT.faturaVencida...`, `InvoiceIT.faturaPaga...` | Novo estado sem teste | `InvoiceStatus` |
| `INV-FIN-010` | Parcelas por ciclo, sem antecipar total | `covered` | `InstallmentService`, `InvoiceGenerationService` | `InvoiceIT.compraParcelada...`, `correcaoDeCompraParcelada...` | Duplicar/antecipar parcela | `InstallmentService` |
| `INV-FIN-011` | Item conta uma vez; total considera pagamentos | `covered` | `InvoiceBalanceService` | `InvoiceIT`, `FinalInvoiceIT.itemManual...` | Espelho somado duas vezes | `InvoiceBalanceService` |
| `INV-FIN-012` | Crédito por vencimento; paga não reabre | `covered` | `InvoiceBalanceService` | `InvoiceIT.creditoExcedente...`, `FinalInvoiceIT.creditoExcedente...` | Crédito virar receita | `InvoiceBalanceService` |
| `INV-FIN-013` | Mudança de ciclo não reescreve fechada/paga | `covered` | `CardCycleService`, `InvoiceGenerationService` | `InvoiceIT.posFechamento...` | Reescrever fatura | `CardCycleService` |
| `INV-FIN-014` | Transação pós-fechamento vai ao ciclo seguinte | `covered` | `InvoiceGenerationService.invoiceForDate` | `InvoiceIT.posFechamento...` | Ciclo errado | `InvoiceGenerationService` |
| `INV-FIN-015` | Isolamento por usuário/cartão | `covered` | Repositórios com `userId`; `SecurityConfig` | `IsolationIT`, `FinalIsolationIT`, `GoalsIT.isolaMetas...` | Query sem `userId` | módulos/repositórios |
| `INV-FIN-016` | Não-BRL fora dos totais; motivo visível | `covered` | `ReportingService:252,274`; `WealthService` | `FinancialRulesIT.moedaDiferenteDeBrl...`, `GoalsIT.recusaFonte...`, `WealthIT`, `InvestmentContributionIT` | Misturar moeda | `ReportingService` |
| `INV-FIN-017` | `currentBalance` só BANK/CASH/WALLET ACTIVE | `covered` | `ReportingService` | `DashboardIT`, `FinalDashboardIT` | Incluir cartão/inativo | `ReportingService` |
| `INV-FIN-018` | Última sync relevante do filtro | `covered` | `ReportingService`, `SyncQueryService` | `DashboardIT`, `FinalDashboardIT` | Sync global indevida | `ReportingService` |
| `INV-FIN-019` | Falha isolada; dados preservados | `covered` | `SyncJobService`, `SyncStateService` | `SyncJobIT.falhaDeUmaConexao...`, `SyncRecoveryIT` | Fila bloquear | `SyncJobService` |
| `INV-FIN-020` | Rate limit/backoff; reprocessar não duplica | `covered` | `SyncJobService`, `SyncProperties`, `TransactionImportService` | `SyncJobIT.*`, `ImportIntegrityIT` | Duplicação/rajada | `SyncJobService` |
| `INV-FIN-021` | Snapshot imutável/idempotente, sem rentabilidade | `covered` | `WealthSnapshotService` | `WealthSnapshotIT`, `RetentionJobIT` | Snapshot duplicado | `WealthSnapshotService` |
| `INV-FIN-022` | Ausência marca indisponível, não apaga | `covered` | `InvestmentImportService` | `InvestmentImportIT.*` | Apagar histórico | `InvestmentImportService` |
| `INV-FIN-023` | Falha de investimento não derruba sync | `covered` | `PluggySyncService` | `InvestmentImportIT.falhaDeRecursosNaoInterrompe...`, `SyncRecoveryIT` | Sync total falhar | `PluggySyncService` |
| `INV-FIN-024` | Mesmo saldo não conta integralmente em várias metas | `covered` | `GoalProgressService.validateSourceCapacity` | `GoalsIT.multiplasMetas...`, `validaFontes...` | Dupla contagem | `GoalProgressService` |
| `INV-FIN-025` | Campos sensíveis cifrados autenticados | `covered` | `CryptoService`, `KeyRing`, `EncryptedValueReader` | `CryptoServiceTest`, `BackupRestoreIT`, `KeyRotationIT` | Campo novo em claro | `shared/crypto` |
| `INV-FIN-026` | Sem segredo/PII em log/erro/export | `covered` | `SensitiveDataMasker`, `SyncMetrics`, `ExportService` | `SecretHandlingIT`, `ExportIT` | Vazamento | `shared/logging`, `ExportService` |

## Precedência entre camadas (US3 AC3)

Para valor efetivo de transação: `correção do usuário` > `valor da origem`;
valor da origem é preservado para auditoria (`INV-FIN-007`). Para total de
fatura: `maior evidência entre pagamento local e Bill oficial`, com crédito
aplicado por vencimento (`INV-FIN-002`, `INV-FIN-011`, `INV-FIN-012`). Para
relatórios: `competência` (POSTED/RECONCILED) e exclusão de moeda ≠ BRL
(`INV-FIN-006`, `INV-FIN-016`).

## Lacunas e riscos

| ID | Item | Impacto |
| --- | --- | --- |
| `RISK-001` | Reembolso anterior à compra não revinculado (`INV-FIN-005`) | Despesa original permanece integral; reembolso não reduz |
| `RISK-002` | Alteração de crédito/carry-forward | Pode reabrir fatura paga se teste não cobrir |
| `RISK-003` | Novo status de fatura | Transição sem teste |
| `RISK-007` | Fila de instância única para órfãos | Escala horizontal exige decisão |
| `RISK-008` | `RECALCULATE_INVOICE` vestigial | Job manual “sucede” sem recalcular |

## Regra

Nenhuma invariante foi alterada. `partial` não foi promovida a `covered`.
