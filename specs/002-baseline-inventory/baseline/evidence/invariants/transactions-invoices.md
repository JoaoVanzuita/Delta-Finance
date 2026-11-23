# Invariantes — transações, transferências, faturas, pagamentos e estornos

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (código/testes) — `observed`
**Referências**: FR-014, FR-015; US3 AC1, US3 AC3

| ID | Status | Evidência | Teste | Risco | Extensão |
| --- | --- | --- | --- | --- | --- |
| `INV-FIN-001` | `covered` | `shared/money/Money.java` (BigDecimal escalado); `transactions/domain/Transaction.java` (tipo/sinal); `ManualTransactionService` valida tipo | `unit/money/MoneyTest`, `MoneyJsonModuleTest`, `FinalFinancialRulesIT` | Novo tipo/campo pode quebrar sinal/locale | `shared/money`, `TransactionType` |
| `INV-FIN-002` | `covered` | `InvoiceBalanceService` (itens + pagamentos, `max` de evidência); `InvoiceGenerationService` (pagamento de fatura vira item espelho) | `InvoiceIT.compraEPagamentoNaoDuplicamDespesas`, `FinalInvoiceIT.faturasParcelasPagamentosECorrecoesFechamSemDuplicarCompras` | Alterar espelho/pagamento pode duplicar despesa | `InvoiceBalanceService`, `InvoiceMirrorListener` |
| `INV-FIN-003` | `covered` | `ManualTransactionService` cria 2 pernas `TRANSFER`; `InternalMatchService` confirma movimento interno; `CategoryKind.TRANSFER` excluído dos totais | `TransferCategoryIT`, `ManualEntriesIT`, `InternalMatchIT` | Transferência genérica do provedor pode ser tratada como interna | `InternalMatchService`, `ImportCategoryResolver` |
| `INV-FIN-004` | `covered` | `ReportingService.entries` usa a mesma projeção dos totais; `DrillDownService` reutiliza `ReportingService` | `FinalInvoiceIT.resumoCategoriasSerieEEntriesUsamAMesmaProjecao`, `DashboardIT`, `QueryBudgetIT` | Filtro divergente quebra soma | `ReportingService`, `DrillDownService` |
| `INV-FIN-005` | `partial` | `RefundMatcher`, `InvoiceMirrorListener`, `ReportEntryAssembler` | `InvoiceIT.estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio`, `FinalInvoiceIT.filtroQueIsolaReducaoNaoProduzDespesaNegativa`, `FinalInvoiceIT.filtroRefundNaoIncluiJurosETarifas` | **Gap**: reembolso que chega antes da compra não é revinculado em sync posterior; fica com `related_transaction_id` nulo (`docs/reviews/regras-financeiras.md:71`) | `RefundMatcher`, `ReportEntryAssembler` |
| `INV-FIN-006` | `covered` | `TransactionImportService` atualiza `PENDING`→`POSTED` no mesmo registro; `TransactionQueryService`/`ReportingService` excluem pendentes | `InvoiceIT.transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva`, `SyncRecoveryIT.pendingViraPostedNoMesmoRegistro` | Duplicar registro ao efetivar ou contar pendente em relatório | `TransactionImportService`, `ReportingService` |
| `INV-FIN-007` | `covered` | `TransactionCorrectionService`, `ImportTransactionRules` (correção prevalece); auditoria de valor da origem | `TransactionCorrectionIT`, `ImportIntegrityIT` | Sync sobrescrever correção | `TransactionCorrectionService`, `ImportTransactionRules` |
| `INV-FIN-008` | `covered` | `TransactionImportService` dedup por `external_identity_history`; correção preservada | `ImportIntegrityIT`, `SyncRecoveryIT`, `ItemIdChangeIT` | Reprocessar janela duplicar compras | `TransactionImportService` |
| `INV-FIN-009` | `covered` | `InvoiceStatus`, `InvoiceBalanceService.statusFor` | `InvoiceIT.faturaVencidaComPagamentoParcialFicaOverdue`, `InvoiceIT.faturaPaga...`, `FinalInvoiceIT` | Novo estado sem transição testada | `InvoiceStatus`, `InvoiceBalanceService` |
| `INV-FIN-010` | `covered` | `InstallmentService`, `InvoiceGenerationService` | `InvoiceIT.compraParceladaEmTresCiclosSubstituiEspelhoEProjetaParcelas`, `correcaoDeCompraParceladaMantemValorDasParcelas`, `exclusaoDeCompraParcelada...` | Antecipar total ou duplicar parcela | `InstallmentService` |
| `INV-FIN-011` | `covered` | `InvoiceBalanceService.totals`/`applyTotals`; item espelho vinculado conta uma vez | `InvoiceIT.compraEPagamentoNaoDuplicamDespesas`, `FinalInvoiceIT.itemManualComTotalDeParcelasUmCompoeOsRelatorios` | Item espelho somado duas vezes | `InvoiceBalanceService` |
| `INV-FIN-012` | `covered` | `InvoiceBalanceService` (creditPool por vencimento; `PAID` não reabre) | `InvoiceIT.creditoExcedenteECarryForward`, `InvoiceIT.faturaPagaNaoAceitaItensNemCorrecaoDeCompra`, `FinalInvoiceIT.creditoExcedenteNaoDeixaDespesaNegativaEContinuaComoCredito` | Crédito virar receita ou reabrir fatura | `InvoiceBalanceService` |
| `INV-FIN-013` | `covered` | `CardCycleService`, `InvoiceGenerationService` (ciclo futuro) | `InvoiceIT.posFechamentoVaiParaCicloSeguinteEMudancaDeCicloNaoReescreve` | Reescrever fatura fechada/paga | `CardCycleService` |
| `INV-FIN-014` | `covered` | `InvoiceGenerationService.invoiceForDate` | `InvoiceIT.posFechamentoVaiParaCicloSeguinteEMudancaDeCicloNaoReescreve` | Alocar no ciclo errado | `InvoiceGenerationService` |

## Notas

- `INV-FIN-005` é a única invariante `partial` deste grupo. O gap está documentado
  na revisão de regras financeiras e **não foi corrigido** na F00.
- `INV-FIN-003` depende de `TransferCategoryIT` para distinguir transferência
  externa de interna.
- Nenhuma regra foi alterada.

## Riscos abertos

| ID | Risco | Próximo passo |
| --- | --- | --- |
| `RISK-001` | Reembolso anterior à compra não é revinculado | F01/F04 decidir revinculação por sync; adicionar teste |
| `RISK-002` | Alteração de crédito/carry-forward pode reabrir fatura paga | Usar `InvoiceIT`/`FinalInvoiceIT` como regressão |
| `RISK-003` | Novo status de fatura sem transição testada | Cobrir `InvoiceBalanceService.statusFor` |
