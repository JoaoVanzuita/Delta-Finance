# Guardrails — F00 para F01–F09

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Escopo**: restrições que as Features F01–F09 devem respeitar ao consumir esta
baseline. A F00 não altera produto.

## 1. Escopo da F00

A F00 é auditoria e preparação. Está **fora do escopo** e não foi executado:

- implementar qualquer funcionalidade de F01–F09;
- refatorar módulos, renomear domínios ou mudar arquitetura;
- redesenhar telas, componentes ou navegação;
- alterar comportamento, contrato OpenAPI, migrations, banco ou deployment;
- corrigir falhas preexistentes, testes instáveis ou problemas visuais;
- criar testes, migrations, endpoints ou módulos de produto.

Fonte: `spec.md` (Out of Scope), `plan.md` (Constraints), research Decisão 1 e 11.

## 2. Guardrails para F01–F09

| # | Guardrail | Evidência que o fundamenta | Regra para F01–F09 |
| --- | --- | --- | --- |
| G1 | Preservar sync e reconciliação | [`baseline-flows.md`](./baseline-flows.md); [`evidence/flows/`](./evidence/flows/) | Não reescrever fila, scheduler, retry, deduplicação ou estados de `sync_job`/`sync_run` sem teste de regressão e evidência do comportamento atual |
| G2 | Preservar faturas e pagamentos | [`baseline-flows.md#flow-recalculate-invoice`](./baseline-flows.md); [`baseline-invariants.md`](./baseline-invariants.md) | Não alterar geração, pagamento, estorno ou recálculo de fatura sem cobrir as invariantes mapeadas |
| G3 | Preservar importação bancária | [`baseline-flows.md#flow-sync-connection`](./baseline-flows.md); [`evidence/inventory/backend-connections-integrations-sync.md`](./evidence/inventory/backend-connections-integrations-sync.md) | Manter idempotência, deduplicação e o mock `PluggyStub`/`MockWebServer`; não contatar a Pluggy real em testes |
| G4 | Migrations imutáveis | `server/src/main/resources/db/migration/` (V001–V019); [`evidence/inventory/migrations.md`](./evidence/inventory/migrations.md) | Nunca editar migration aplicada; criar nova migration versionada e registrar no inventário |
| G5 | Isolamento por usuário | [`evidence/inventory/backend-auth-security-shared.md`](./evidence/inventory/backend-auth-security-shared.md); `docs/security.md` | Toda query/mutação nova deve filtrar pelo usuário autenticado; nenhuma fixture pode representar usuário real |
| G6 | Proteção de dados e segredos | [`evidence/environment.md`](./evidence/environment.md); `docs/security.md` | Nenhum PII, token, Item ID integral, payload bancário ou valor financeiro real em código, teste, log, screenshot ou baseline |
| G7 | Contrato de API explícito | `specs/001-finance/contracts/openapi.yaml`; [`evidence/inventory/openapi.md`](./evidence/inventory/openapi.md) | Alteração de operação exige atualização do OpenAPI e regeneração de `client/src/lib/api/schema.d.ts`; a F00 não alterou nenhum dos dois |
| G8 | Evidência antes de reescrita | [`baseline-feature-inventory.md`](./baseline-feature-inventory.md); [`baseline-flows.md`](./baseline-flows.md); [`baseline-invariants.md`](./baseline-invariants.md) | Antes de substituir um mecanismo, citar a entrada de inventário, o fluxo e o teste que comprovam o comportamento atual |
| G9 | Snapshot datado | [`README.md`](./README.md) | Atualizações posteriores registram novo commit/data/delta; não reescrever silenciosamente a evidência antiga |
| G10 | Sem dados reais em evidência | [`evidence/validation-redaction.md`](./evidence/validation-redaction.md) | Fixtures sintéticas, manifesto sanitizado e curadoria limitada; matriz completa fora do Git |

## 3. Critérios de ADR

Um ADR só pode ser criado se a decisão:

- for necessária para tornar a baseline reproduzível ou interpretável;
- resolver uma contradição que bloqueie F01–F09;
- definir retenção, formato ou arquivamento de evidência que precise durar; ou
- registrar uma limitação externa que afete o escopo das próximas Features.

Não criar ADR para fato já decidido no código, para inventário, para problema
visual ou para prescrever refatoração. Formato: contexto, decisão, alternativas,
consequências, evidência, data e status (FR-027).

## 4. Política de arquivamento

| Artefato | Versionar? | Local |
| --- | --- | --- |
| Relatórios Markdown e JSONs sanitizados | Sim | `specs/002-baseline-inventory/baseline/` |
| Imagens curadas (uma por família de fluxo central) | Sim | `specs/002-baseline-inventory/baseline/visual/` |
| Matriz completa de screenshots | Não | `client/screenshots-output/`; arquivar em ZIP/artefato de CI com SHA-256 |
| Relatórios brutos de teste | Não | `server/target/`, `client/playwright-report/`, `client/test-results/` |
| Logs brutos | Não | Sanitizar antes de citar; nunca versionar conteúdo sensível |
| Checksums | Sim | `baseline/evidence/checksums.sha256` |

## 5. ADRs

**Nenhum ADR necessário.**

Justificativa: a varredura de
[`evidence/adr/decision-scan.md`](./evidence/adr/decision-scan.md) não encontrou
decisão que atendesse aos critérios (reprodutibilidade, contradição bloqueante,
retenção de evidência ou limitação externa). Os achados são:

- `docs/adr/` ausente com referências a ADR-0001/0004/0005 — lacuna documental;
  as decisões já estão no código e não devem ser reinventadas;
- `RECALCULATE_INVOICE` vestigial — remoção/implementação pertence a F01+;
- falhas preexistentes em `InvoiceIT` — correção pertence a F01/F05;
- README de migrations, TLS e webhooks — divergências documentais registradas,
  sem bloquear F01–F09;
- orçamento/recorrência ausentes — decisão de escopo de F06/F07.

Nenhum arquivo em `docs/adr/` foi criado.

## 6. Blockers e riscos

### 6.1 Blockers

| ID | Descrição | Impacto | Evidência | Owner | Próximo passo | Status |
| --- | --- | --- | --- | --- | --- | --- |
| `RISK-010` | `./mvnw verify` falha em 3 testes de `InvoiceIT` | Build local não fica verde; CI reproduz | [`baseline-qa.md#falhas-preexistentes-knownfailures`](./baseline-qa.md#falhas-preexistentes-knownfailures); [`evidence/qa/backend.md`](./evidence/qa/backend.md) | F01/F05 | Tratar como falha preexistente, sem corrigir na F00 | open |
| `RISK-011` | Histórico de execuções do GitHub Actions não consultado | CI-only não comprovado por execução | [`evidence/qa/ci.md`](./evidence/qa/ci.md) | mantenedor | Consultar histórico e registrar URL quando disponível | open |

### 6.2 Riscos financeiros e de domínio

| ID | Descrição | Impacto | Evidência | Próximo passo | Status |
| --- | --- | --- | --- | --- | --- |
| `RISK-001` | Reembolso anterior à compra não é revinculado | Despesa original permanece integral | [`baseline-invariants.md`](./baseline-invariants.md) `INV-FIN-005`; `docs/reviews/regras-financeiras.md:71` | F01/F04 avaliar revinculação; adicionar teste | open |
| `RISK-002` | Alteração de crédito/carry-forward pode reabrir fatura paga | Divergência de saldo | `INV-FIN-012`; `InvoiceIT`/`FinalInvoiceIT` | Usar testes como regressão | open |
| `RISK-003` | Novo status de fatura sem transição testada | Estado inconsistente | `INV-FIN-009`; `InvoiceBalanceService.statusFor` | Cobrir transições | open |
| `RISK-004` | Filtro novo pode quebrar igualdade total↔drill-down | Total não reconcilia | `INV-FIN-004`; `FinalInvoiceIT` | Regressão obrigatória | open |
| `RISK-005` | Multi-moeda pode ocultar motivo | Agregado ambíguo | `INV-FIN-016`; `ReportingService:252,274` | Manter sinalização | open |
| `RISK-006` | Reembolso `partial` afeta relatório | Despesa superestimada | `INV-FIN-005` | Tratar com `RISK-001` | open |
| `RISK-007` | Fila de instância única para recuperação de órfãos | Escala horizontal exige decisão | [`evidence/flows/sync-connection.md`](./evidence/flows/sync-connection.md) | Decidir antes de múltiplas instâncias | open |
| `RISK-008` | `RECALCULATE_INVOICE` vestigial | Job manual “sucede” sem recalcular | [`evidence/flows/recalculate-invoice.md`](./evidence/flows/recalculate-invoice.md) | F01+ decidir remover/implementar | open |
| `RISK-009` | Webhooks citados em documentos antigos e ausentes no schema | F08 pode partir de premissa falsa | [`evidence/inventory/ci-docs-adr.md`](./evidence/inventory/ci-docs-adr.md) | Só implementar com nova evidência | open |

### 6.3 Limitações de evidência

| ID | Descrição | Impacto | Próximo passo | Status |
| --- | --- | --- | --- | --- |
| `RISK-012` | `gitleaks`, `trivy` e `actionlint` ausentes localmente | Segurança/workflows são CI-only | Usar CI ou ambiente separado | accepted |
| `RISK-013` | `02-login-submitting.png` varia por frame de animação | 229/230 capturas são byte-idênticas; uma pode variar | Aceitar como limitação ou estabilizar a animação em F03/F05 | accepted |
| `GAP-ADR` | `docs/adr/` ausente com ADR-0001/0004/0005 citados | Decisões originais não recuperáveis | Registrar lacuna; não inventar decisão | accepted |
| `GAP-MIG` | README de migrations diz “próxima V019”, mas V019 existe | Orientação incorreta | Corrigir em Feature futura | open |
| `GAP-TLS` | Arquitetura marca TLS “em implementação”; código usa `tls` padrão | Documento desatualizado | Atualizar documento em Feature de docs | open |
| `GAP-WH` | `specs/001-finance/tasks.md` cita webhooks inexistentes | Divergência spec↔código | Tratar em F08, se houver | open |

## 7. Mapeamento guardrail → evidência

| Guardrail | Evidência que o sustenta |
| --- | --- |
| G1 (sync/reconciliação) | [`baseline-flows.md`](./baseline-flows.md) `FLOW-SYNC-CONNECTION`/`FLOW-RECONCILE`; `SyncJobIT`, `SyncRecoveryIT`, `SyncCancellationIT` |
| G2 (faturas/pagamentos) | [`baseline-flows.md`](./baseline-flows.md) `FLOW-RECALCULATE-INVOICE`; `InvoiceIT`, `FinalInvoiceIT`, `ProviderBillIT`; `INV-FIN-002`/`011`/`012` |
| G3 (importação) | [`evidence/flows/sync-connection.md`](./evidence/flows/sync-connection.md); `PluggyStub`/`MockWebServer`; `ImportIntegrityIT` |
| G4 (migrations imutáveis) | [`evidence/inventory/migrations.md`](./evidence/inventory/migrations.md); `MigrationIT`; `V001`–`V019` |
| G5 (isolamento) | [`baseline-invariants.md`](./baseline-invariants.md) `INV-FIN-015`; `IsolationIT`, `FinalIsolationIT` |
| G6 (dados/segredos) | [`evidence/qa/redaction.md`](./evidence/qa/redaction.md); [`evidence/visual/redaction.md`](./evidence/visual/redaction.md); `SecretHandlingIT` |
| G7 (contrato de API) | [`evidence/inventory/openapi.md`](./evidence/inventory/openapi.md); `openapi:check`; `schema.d.ts` limpo |
| G8 (evidência antes de reescrita) | [`baseline-feature-inventory.md`](./baseline-feature-inventory.md), [`baseline-flows.md`](./baseline-flows.md), [`baseline-invariants.md`](./baseline-invariants.md) |
| G9 (snapshot datado) | [`README.md`](./README.md) (commit, branch, data, árvore) |
| G10 (sem dados reais) | [`evidence/visual/redaction.md`](./evidence/visual/redaction.md); fixtures sintéticas; matriz completa fora do Git |

## 8. Reuso por F01–F09

As cinco perguntas de reuso estão em
[`evidence/reuse-validation.md`](./evidence/reuse-validation.md). Toda Feature
futura deve citar as entradas de inventário e a invariante correspondente em vez
de repetir esta auditoria.
