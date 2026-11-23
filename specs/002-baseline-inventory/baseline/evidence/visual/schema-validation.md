# Evidência visual — validação do manifesto

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: validação estrutural — `observed`
**Referências**: FR-018, FR-021; SC-006; contrato `visual-baseline.schema.json`

## Validador

`python3 -c "import jsonschema"` **não está instalado** no ambiente. Nenhuma
dependência foi adicionada. A validação foi feita por checagem estrutural
manual/script contra `contracts/visual-baseline.schema.json`.

## Checagens executadas

| Regra do schema | Resultado |
| --- | --- |
| Campos obrigatórios do manifesto | OK |
| `schemaVersion == 1` | OK |
| `commit` com 7–40 hex | OK |
| `environment` com `os/browser/playwright/locale/timezone` | OK |
| `sourceManifest.path` e `sha256` (64 hex) | OK; SHA confere com o arquivo original |
| `run` com `planned/generated/filtered/viewports/themes` | OK |
| `run.generated == len(captures)` | 230 = 230 |
| `captures` com todos os campos obrigatórios | 230/230 |
| `route` inicia com `/` | OK |
| `viewport` no enum | OK |
| `theme` no enum | OK |
| `fixture` no enum | OK |
| `mode` no enum | OK |
| `sha256` de cada captura (64 hex) e conferência do arquivo | 230/230 |
| `issues` com campos obrigatórios | 6/6 |
| `fixStatus == "not_applied"` | 6/6 |
| `exceptions` com `route/reason/nextStep` | 11/11 |

## Resultado do script

```text
captures 230 issues 6 exceptions 11
errors 0
```

## Correspondência com o harness

| Campo | Valor | Fonte |
| --- | --- | --- |
| `run.planned` | 230 | `expandCaptures(CAPTURES)` |
| `run.generated` | 230 | teste Playwright (230 passed) |
| `run.filtered` | false | manifesto original |
| `sourceManifest.sha256` | `b881b7e…0d43` | `sha256sum` |
| Capturas versionadas | 29 | `baseline/visual/*.png` |
| Capturas referenciadas | 230 | 29 em `visual/`, 201 em `client/screenshots-output/` |

## Limitação registrada

Sem `jsonschema`, a validação é estrutural e não substitui um validador formal.
O script verifica tipos, enums, padrões, existência e hashes. Nenhuma captura
planejada ausente ficou sem exceção para variante escura.
