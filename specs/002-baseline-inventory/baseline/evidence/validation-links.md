# Validação — links, âncoras e IDs estáveis

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: verificação estática — `observed`
**Referências**: SC-010, SC-014; T067

## Links relativos e âncoras

Script: percorre todos os `.md` em `baseline/`, extrai cada link markdown,
resolve o caminho relativo e, para `.md`, confere o slug do heading.

```text
links checked 151 problems 0
```

Todos os 151 links relativos resolvem para arquivos existentes. As 20 âncoras
foram conferidas contra os headings correspondentes; nenhuma ficou pendente.

## IDs estáveis

| Família | Total | Únicos | Formato |
| --- | --- | --- | --- |
| `INV-NNN` (inventário) | 51 | 51 | OK |
| `INV-FIN-NNN` (invariantes) | 26 referências / 26 únicos | OK | OK |
| `CAP-NNN` (capturas) | 230 | 230 | OK |
| `VIS-NNN` (problemas) | 6 | 6 | OK |
| `QA-NNN` (execuções) | 13 | 13 | OK |
| `CI-NNN` (workflows) | 3 | 3 | OK |
| `KF-NNN` (falhas) | 3 | 3 | OK |
| `RISK-NNN` (riscos) | 13 | 13 | OK |

## Âncoras verificadas manualmente

- `baseline-feature-inventory.md#inv-NNN--…` — headings `### INV-NNN — …` (inclui `INV-051`).
- `baseline-flows.md#flow-sync-connection` / `#flow-reconcile` /
  `#flow-recalculate-invoice` — headings `## FLOW-…`.
- `baseline-invariants.md#matriz` — heading `## Matriz`.
- `baseline-qa.md#falhas-preexistentes-knownfailures` e `#bloqueios-e-riscos`.
- `baseline-guardrails.md#6-blockers-e-riscos` e `#7-mapeamento-guardrail--evidência`.

## Observação

Os checksums e este arquivo existem no fechamento; nenhum ID foi renumerado após
a criação. `INV-051` foi acrescentado sem alterar `INV-001`–`INV-050`.
