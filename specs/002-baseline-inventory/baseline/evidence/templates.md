# Convenções e templates da baseline

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Referências**: FR-004, FR-005, FR-013; `data-model.md`; `contracts/`.

## IDs estáveis

| Família | Formato | Exemplo | Escopo |
| --- | --- | --- | --- |
| Entrada de inventário | `INV-NNN` | `INV-001` | Único no `inventory.json` |
| Evidência de inventário | `EV-NNN` | `EV-001` | Único dentro da entrada |
| Fluxo | `FLOW-<NOME>` | `FLOW-SYNC-CONNECTION` | Fixo para os três fluxos |
| Invariante | `INV-FIN-NNN` | `INV-FIN-001` | Estável na matriz |
| Captura visual | `CAP-NNN` | `CAP-001` | Único no manifesto |
| Problema visual | `VIS-NNN` | `VIS-001` | Único no manifesto |
| Execução de QA | `QA-NNN` | `QA-001` | Único no `qa-baseline.json` |
| Workflow de CI | `CI-NNN` | `CI-001` | Único no `qa-baseline.json` |
| Falha conhecida | `KF-NNN` | `KF-001` | Único no `qa-baseline.json` |
| Risco/blocker | `RISK-NNN` | `RISK-001` | Único no pacote |
| ADR | `ADR-NNNN` | `ADR-0006` | Global em `docs/adr/` |

IDs não são reutilizados nem renumerados. Um item removido mantém o ID e recebe
status `dismissed`/`resolved` com a data da mudança.

## Taxonomia de status de capacidade

| Status | Critério | Evidência mínima |
| --- | --- | --- |
| `implemented` | Fluxo identificável em código, contrato ou interface, com comportamento coerente | Arquivo, rota, migration ou teste |
| `partial` | Parte das camadas/fluxo existe, ou falta teste/cobertura relevante | O que existe + lacuna explícita (`gap`) |
| `not_found` | Nenhuma evidência após busca documentada em todas as superfícies | `searchLog` com termos, superfícies, comandos e conclusão |
| `uncertain` | Evidência insuficiente, contraditória ou busca inconclusiva | `openQuestion` + `nextStep` |

Regras: `not_found` não prova impossibilidade; `partial` não é `implemented`;
documentação isolada não sustenta `implemented`.

## Classes de evidência

| Classe | Significado | Exigência |
| --- | --- | --- |
| `observed` | Lido ou executado no commit registrado | Caminho, comando ou teste |
| `inferred` | Derivado de evidência observada, sem execução direta | Base da inferência + o que falta confirmar |
| `hypothesis` | Possibilidade não verificada | Próximo passo para confirmar/refutar |

## Formato das entradas de inventário (Markdown)

```markdown
### INV-NNN — <Capacidade>

- **Grupo**: backend | frontend | api | migrations | tests | ci | docs | cross-cutting
- **Status**: implemented | partial | not_found | uncertain
- **Classe de evidência**: observed | inferred | hypothesis
- **Evidência**:
  - `EV-NNN` — tipo, referência, descrição (`observed`)
- **Relacionado**: rotas, módulos, operações, migrations, testes, docs
- **Observações**: justificativa curta
- **Lacuna** (se `partial`): ...
- **Busca** (se `not_found`): termos, superfícies, comando, conclusão
- **Pergunta aberta / próximo passo** (se `uncertain`): ...
```

## Formato dos registros de fluxo

Campos obrigatórios em `data-model.md#flowrecord`: `id`, `name`, `status`,
`trigger`, `actors`, `preconditions`, `steps`, `states`, `idempotency`, `retry`,
`cancellation`, `failureModes`, `observability`, `tests`, `extensionPoints`,
`evidenceClass`, `openQuestions` (se `uncertain`).

Cada passo cita arquivo, teste, documento ou execução. Nenhuma afirmação sem
classe de evidência.

## Formato dos registros de invariante

`id`, `source`, `statement`, `status` (`covered`/`partial`/`not_covered`/
`uncertain`), `evidence`, `tests` (obrigatório em `covered`/`partial`), `risk`,
`extensionPoints`, `notes`.

## Formato dos registros visuais

Captura: `id`, `route`, `commit`, `command`, `viewport`, `width`, `height`,
`theme`, `fixture`, `state`, `file`, `sha256`, `mode`, `issueIds`.

Problema: `id`, `route`, `viewport`, `theme`, `state`, `description`,
`severity`, `evidence`, `classification`, `status`, `fixStatus: not_applied`.

## Formato dos registros de QA

Execução: `id`, `command`, `cwd`, `source`, `status`, `startedAt`,
`durationSeconds`, `exitCode` (local), `counts`, `artifacts`, `limitations`.

Workflow: `id`, `file`, `triggers`, `jobs`, `permissions`, `localEquivalent`,
`evidence`.

## Regras de escrita

- Toda evidência de execução cita `commit` e data.
- Nenhum dado real, segredo, token, Item ID integral ou valor financeiro
  sensível é versionado.
- Consolidação e validação não são `[P]` porque editam o mesmo artefato final.
- Um artefato não é marcado concluído sem comando, leitura ou captura revisada.
