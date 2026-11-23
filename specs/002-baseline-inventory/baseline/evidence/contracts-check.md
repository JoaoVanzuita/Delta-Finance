# Evidência — Checagem dos contratos da baseline

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:13:55-03:00`
**Classe**: estática (leitura) + validação estrutural

## Contratos presentes

| Contrato | Estado | Tamanho |
| --- | --- | --- |
| `specs/002-baseline-inventory/contracts/README.md` | presente | 2 867 bytes |
| `specs/002-baseline-inventory/contracts/inventory-entry.schema.json` | presente | 5 656 bytes |
| `specs/002-baseline-inventory/contracts/visual-baseline.schema.json` | presente | 7 456 bytes |
| `specs/002-baseline-inventory/contracts/qa-baseline.schema.json` | presente | 7 912 bytes |

Todos os schemas declaram JSON Schema 2020-12 e são sintaticamente válidos como
JSON (`jq`/`python3 -m json.tool`).

## Caminhos declarados no `quickstart.md`

Verificados os caminhos citados no roteiro:

| Caminho | Estado |
| --- | --- |
| `specs/002-baseline-inventory/baseline/README.md` | criado por T001 |
| `specs/002-baseline-inventory/baseline/visual/` | criado por T001 |
| `specs/002-baseline-inventory/baseline/inventory.json` | criado por T007 |
| `specs/002-baseline-inventory/baseline/qa-baseline.json` | criado por T060 |
| `specs/002-baseline-inventory/baseline/visual/manifest.json` | criado por T048 |
| `specs/002-baseline-inventory/baseline/evidence/checksums.sha256` | criado por T074 (última escrita) |
| `client/screenshots/db.ts` | presente |
| `client/screenshots/mockApi.ts` | presente |
| `client/screenshots-output/` | gerado por `npm run screenshots` (ignorado pelo Git) |
| `.github/workflows/` | presente (`ci.yml`, `security.yml`, `release.yml`) |
| `server/src/main/resources/db/migration` | presente (V001–V019) |
| `specs/001-finance/contracts/openapi.yaml` | presente |

## Divergências e ausências

Nenhum arquivo obrigatório ausente. Observações:

- O validador `jsonschema` via `python3 -m jsonschema` pode não estar instalado;
  a checagem estrutural manual é o fallback previsto em T053, T061 e T068.
- Os contratos cobrem `inventory.json`, `visual/manifest.json` e
  `qa-baseline.json`; os relatórios Markdown seguem `data-model.md` e não têm
  schema JSON.

Resultado: contratos e caminhos consistentes com o plano (FR-001; SC-006,
SC-007).
