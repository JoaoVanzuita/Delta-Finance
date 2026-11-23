# Invariantes — sync, idempotência, deduplicação, reconciliação e histórico

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (código/testes) — `observed`
**Referências**: FR-014, FR-015; US3 AC1, US3 AC3

| ID | Status | Evidência | Teste | Risco | Extensão |
| --- | --- | --- | --- | --- | --- |
| `INV-FIN-019` | `covered` | `SyncJobService.runDue` processa por job; falha de conexão isolada; `SyncStateService` preserva último estado | `SyncJobIT.falhaDeUmaConexaoNaoBloqueiaAsDemais`, `SyncRecoveryIT.falhaDoProvedorPreservaDadosERetenta`, `SyncRecoveryIT.credenciaisRecusadasNaoApagamHistorico` | Uma falha bloquear a fila | `SyncJobService`, `SyncStateService` |
| `INV-FIN-020` | `covered` | `SyncJobService.enqueue` idempotente + claim atômico; `TransactionImportService` dedup por `external_identity_history`; `SyncProperties.retryDelay` | `SyncJobIT.enfileiramentoRepetidoDevolveMesmoJobEProcessaUmaVez`, `doisWorkersNaoProcessamOMesmoJob`, `rateLimitReagendaSemPerderDados`, `ImportIntegrityIT` | Reprocessar duplicar registros | `SyncJobService`, `TransactionImportService` |
| `INV-FIN-008` | `covered` | Ver [`transactions-invoices.md`](./transactions-invoices.md) | `ImportIntegrityIT`, `ItemIdChangeIT` | Duplicação por identidade externa | `TransactionImportService` |
| `INV-FIN-022` | `covered` | `InvestmentImportService` marca posição ausente como indisponível; não apaga | `InvestmentImportIT.listaVaziaDePosicoesComRecursosDisponiveisNaoMarcaPosicoesComoIndisponiveis`, `ressincronizacaoNaoDuplicaEMarcaPosicaoAusente`, `WealthSnapshotIT` | Apagar histórico em leitura vazia | `InvestmentImportService` |
| `INV-FIN-023` | `covered` | `PluggySyncService` isola falha de investimentos | `InvestmentImportIT.falhaDeRecursosNaoInterrompeImportacaoDePosicoes`, `SyncRecoveryIT` | Falha de investimento derrubar sync | `PluggySyncService` |
| `INV-FIN-021` | `covered` | `WealthSnapshotService` (unique por usuário/data; trigger SCHEDULED/MANUAL); não calcula rentabilidade | `WealthSnapshotIT.capturaListaDetalhaEIsolaSnapshots`, `WealthSnapshotIT.rejeitaDataFutura`, `RetentionJobIT` | Snapshot mutável/duplicado | `WealthSnapshotService` |
| `INV-FIN-003` | `covered` | `InternalMatchService` (score determinístico, confirmação do usuário) | `InternalMatchIT`, `TransferCategoryIT` | Confirmação automática indevida | `InternalMatchService` |
| `INV-FIN-015` | `covered` | Repositórios filtram `userId`; `SecurityConfig` | `IsolationIT`, `FinalIsolationIT`, `InvestmentDashboardIT.naoExpoePosicaoDeOutroUsuario`, `GoalsIT.isolaMetasEntreUsuarios` | Query sem `userId` | módulos/repositórios |
| `INV-FIN-025` | `covered` | `CryptoService` (AES-GCM), `KeyRing`, `EncryptedValueReader` | `CryptoServiceTest`, `EncryptedValueReaderTest`, `BackupRestoreIT`, `KeyRotationIT` | Campo novo em claro | `shared/crypto` |
| `INV-FIN-026` | `covered` | `SensitiveDataMasker`, `SyncMetrics` (sem valor), logs sanitizados | `SecretHandlingIT`, `ExportIT`, `LanHttpSecurityIT` | Log/export vazar segredo | `shared/logging`, `ExportService` |

## Observações

- `SyncRecoveryIT` é a principal regressão de preservação de histórico:
  - `listaVaziaNaoRemoveHistorico`
  - `ausenciaConclusivaRemoveAutomaticamenteEPreservaHistorico`
  - `leituraTruncadaNaoMarcaAusencias`
  - `remocaoDeItemInterrompeNovasSincronizacoesEPreservaHistorico`
- `SyncCancellationIT` cobre cancelamento/timeout/órfão sem duplicar dados.
- `MigrationIT` valida o schema; `BackupRestoreIT` valida restauração.

## Riscos

| ID | Risco | Próximo passo |
| --- | --- | --- |
| `RISK-007` | Fila é de instância única para recuperação de órfãos | Documentar decisão (ADR-0004 ausente) antes de escalar |
| `RISK-008` | `RECALCULATE_INVOICE` vestigial pode induzir job inócuo | F01+ decidir remoção/implementação |
| `RISK-009` | Webhooks não existem; documento cita versão antiga | Não implementar sem nova evidência |

Nenhuma regra foi alterada.
