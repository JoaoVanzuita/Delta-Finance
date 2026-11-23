# Validação das invariantes

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: verificação estática + revisão — `observed`
**Referências**: SC-005; US3 AC2–US3 AC4

## Cobertura

```bash
grep -c '^| `INV-FIN-' specs/002-baseline-inventory/baseline/evidence/invariants/source.md
# 26
grep -c '^| `INV-FIN-' specs/002-baseline-inventory/baseline/baseline-invariants.md
# 26
```

- 26 invariantes extraídas de `specs/001-finance/spec.md` (FR-053–FR-135) e dos
  princípios do guia.
- 26 invariantes na matriz final — nenhuma perdida.
- `INV-01`–`INV-06` do roadmap são investigações/pendências, registradas
  separadamente e não contadas como invariantes financeiras.

## Regra sem teste → `partial`

| Invariante | Implementação | Teste | Status |
| --- | --- | --- | --- |
| `INV-FIN-005` | `RefundMatcher` + `ReportEntryAssembler` | Cobre redução/limite, mas **não** o caso “reembolso antes da compra” | `partial` (correto) |

Todas as demais têm ao menos um teste relevante citado; nenhuma regra
implementada foi marcada `covered` sem teste.

## Nenhuma regra alterada

```bash
git diff --name-only -- server/ | wc -l    # 0
git diff --name-only -- specs/001-finance/ | wc -l  # 0
```

- Nenhum arquivo de `server/` ou `specs/001-finance/` foi modificado.
- A F00 apenas registrou risco/pergunta; não relaxou nem corrigiu regra.

## Revisão de afirmações

| Afirmação | Evidência | Classe |
| --- | --- | --- |
| Compra/pagamento não duplicam | `InvoiceIT.compraEPagamentoNaoDuplicamDespesas` | `observed` |
| Pendente vira POSTED no mesmo registro | `SyncRecoveryIT.pendingViraPostedNoMesmoRegistro` | `observed` |
| Total = drill-down | `FinalInvoiceIT.resumoCategoriasSerieEEntriesUsamAMesmaProjecao` | `observed` |
| Não-BRL fora dos totais | `FinancialRulesIT.moedaDiferenteDeBrlNaoEntraNosTotaisConsolidados` | `observed` |
| Snapshot imutável/idempotente | `WealthSnapshotIT` | `observed` |
| Isolamento | `IsolationIT`, `FinalIsolationIT` | `observed` |
| Reembolso parcial | `RefundMatcher` + review; lacuna | `observed` + `inferred` |

## Riscos registrados

`RISK-001`–`RISK-009` em [`baseline-invariants.md`](../../baseline-invariants.md)
e [`baseline-guardrails.md`](../../baseline-guardrails.md). Nenhum risco foi
“resolvido” por suposição.

## Resultado

SC-005 atendido: 100% das invariantes têm status, evidência, risco e ponto de
extensão; a única lacuna está explicitamente `partial`. Nenhuma regra foi
alterada.
