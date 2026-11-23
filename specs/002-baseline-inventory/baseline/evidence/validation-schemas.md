# Validação — sintaxe e schemas

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: validação estrutural — `observed`
**Referências**: contratos; SC-001, SC-005; T068

## Sintaxe JSON

```bash
for f in inventory.json visual/manifest.json qa-baseline.json; do
  python3 -m json.tool "specs/002-baseline-inventory/baseline/$f" > /dev/null
done
```

Resultado: 3/3 válidos.

## Validador de schema

`python3 -c "import jsonschema"` falha — o pacote **não está instalado**.
Nenhuma dependência foi adicionada. A validação foi estrutural/manual contra os
três schemas, com script que verifica campos obrigatórios, enums, padrões e
condicionais.

## Envelope de `inventory.json`

| Campo | Valor |
| --- | --- |
| `status` | `complete_with_blockers` |
| `blockers` | `RISK-010`, `RISK-011`, `RISK-012`, `RISK-013` |
| `artifacts` | 9 relatórios/manifests com SHA-256 |

## `inventory.json` × `inventory-entry.schema.json`

| Verificação | Resultado |
| --- | --- |
| 51 entradas, 51 IDs únicos | OK |
| Campos obrigatórios (`id/capability/group/status/evidenceClass/evidence/notes`) | 51/51 |
| `id` no padrão `INV-NNN` | 51/51 |
| `group` no enum | 51/51 |
| `status` no enum (`46 implemented`, `5 not_found`) | 51/51 |
| `evidenceClass` no enum | 51/51 |
| Evidência com `id/type/reference/description/classification/sanitized` | 100% |
| `EV-NNN` único dentro da entrada | OK |
| `sanitized: true` | 100% |
| `partial` com `gap` | sem `partial` no inventário |
| `not_found` com `searchLog` completo (termos, 10 superfícies, comandos, conclusão, data, commit) | 5/5 |
| `uncertain` com `openQuestion` e `nextStep` | sem `uncertain` |
| `additionalProperties` permitidas | OK |

## `visual/manifest.json` × `visual-baseline.schema.json`

| Verificação | Resultado |
| --- | --- |
| 230 capturas, `run.generated == 230` | OK |
| Campos obrigatórios de captura | 230/230 |
| Hash de cada imagem confere | 230/230 |
| `sourceManifest.sha256` confere | OK |
| 6 problemas com `fixStatus: not_applied` | OK |
| 11 exceções com `route/reason/nextStep` | OK |

Detalhe: [`evidence/visual/schema-validation.md`](./visual/schema-validation.md).

## `qa-baseline.json` × `qa-baseline.schema.json`

| Verificação | Resultado |
| --- | --- |
| 13 execuções, 3 workflows, 3 falhas, 5 blockers | OK |
| `exitCode` em toda execução local `passed`/`failed` | 13/13 |
| `blocked`/`not_run` com `limitations` | nenhuma ocorrência |
| `knownFailures` com `preExisting: true` | 3/3 |
| `blockers` com campos obrigatórios | 5/5 |

Detalhe: [`evidence/qa/schema-validation.md`](./qa/schema-validation.md).

## Limitação

A ausência de `jsonschema` impede validação formal; a checagem cobre os campos,
enums, padrões e condicionais dos três contratos. Nenhuma verificação não
executada foi apresentada como aprovada.
