# Evidência QA — validação do schema

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: validação estrutural — `observed`
**Referências**: FR-025, FR-026; contrato `qa-baseline.schema.json`; US5 AC3

## Validador

`jsonschema` não está instalado; nenhuma dependência foi adicionada. A validação
foi manual/script contra `contracts/qa-baseline.schema.json`.

## Checagens

| Regra | Resultado |
| --- | --- |
| Campos obrigatórios do pacote | OK |
| `schemaVersion == 1` | OK |
| `commit` 7–40 hex | OK |
| `environment` com 7 campos | OK |
| `runs` com `id/command/cwd/source/status/startedAt` | 13/13 |
| `id` no padrão `QA-NNN` | OK |
| `source` em `local/ci` | OK |
| `status` em `passed/failed/blocked/not_run` | OK |
| `exitCode` em toda execução local `passed`/`failed` | 13/13 |
| `limitations` em `blocked`/`not_run` | nenhuma ocorrência |
| `workflows` com `id/file/triggers/jobs/permissions/evidence` | 3/3 |
| Jobs com `name/runner/commands` | OK |
| `knownFailures` com `preExisting: true` | 3/3 |
| `blockers` com `description/impact/nextStep/status` | 5/5 |

## Resultado do script

```text
runs 13 workflows 3 knownFailures 3 blockers 5
errors 0
```

## Nenhuma verificação não executada está como `passed`

- `QA-001` está `failed` (3 testes), não `passed`.
- Verificações CI-only estão em `ci.md` com `evidence: not_available`, não em
  `runs`.
- Spotless/Checkstyle/SpotBugs estão `passed` porque foram executados
  separadamente (QA-009), não por suposição.

## Limitação

A ausência de `jsonschema` impede validação formal de formato; a checagem cobre
tipos, enums, padrões, campos condicionais e coerência com os logs.
