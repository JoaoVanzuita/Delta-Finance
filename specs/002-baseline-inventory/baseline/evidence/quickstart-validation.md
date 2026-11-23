# Validação do quickstart (dry-run)

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:36:40-03:00`
**Classe**: execução — `observed`
**Referências**: SC-006, SC-007, SC-010; T072

## Comandos executados

```bash
git rev-parse HEAD
git branch --show-current
git status --porcelain
date -Iseconds

for f in inventory.json visual/manifest.json qa-baseline.json; do
  python3 -m json.tool "specs/002-baseline-inventory/baseline/$f" >/dev/null
done

jq '.entries|length' specs/002-baseline-inventory/baseline/inventory.json
jq '.run' specs/002-baseline-inventory/baseline/visual/manifest.json
jq '[.runs[].status]|group_by(.)|map({(.[0]):length})|add' \
  specs/002-baseline-inventory/baseline/qa-baseline.json

(cd server && ./mvnw -B --no-transfer-progress verify)
(cd client && npm run verify)
(cd client && npm run format:check)
(cd client && npm run test:e2e)
(cd client && npm run screenshots)
(cd client && npm run openapi:check)
./deploy/scripts/check-version.sh
docker compose config --quiet
cp deploy/release/.env.example .env.release
docker compose --env-file .env.release -f compose.release.yaml config --quiet
rm -f .env.release
```

## Resultados

| Etapa | Resultado | Observação |
| --- | --- | --- |
| Snapshot | commit `a6eef76…`, branch `chore/roadmap-f00-baseline`, árvore só com `specs/002-baseline-inventory/` | OK |
| JSONs | 3/3 válidos (`json.tool`) | OK |
| Inventário | 51 entradas | OK |
| Manifesto visual | 230 planejadas / 230 geradas / `filtered:false` | OK |
| QA | 12 `passed`, 1 `failed` (backend) | Falha preexistente e segunda execução documentadas |
| Backend | exit 1; 352/355 | 3 falhas `InvoiceIT` |
| Frontend | exit 0; 210/210 | OK |
| Formatação | exit 0 | OK |
| E2E | exit 0; 91/91 | OK |
| Screenshots | exit 0; 230/230 | OK |
| OpenAPI | exit 0; sem diff | OK |
| Versão | `0.2.0-beta.2` | OK |
| Compose dev/release | exit 0 | OK |
| Matriz visual | 230 PNGs, 26 MB, hash do manifesto | OK |
| Checklist | 16/16 | OK |
| Diff | apenas `specs/002-baseline-inventory/` | OK |
| PII/segredos | nenhuma ocorrência real | OK |

## Diferenças e limitações

| Item | Diferença | Registro |
| --- | --- | --- |
| Backend | 3 falhas preexistentes em `InvoiceIT` | `KF-001`–`KF-003`; `RISK-010` |
| `verify` backend | Para no failsafe; análise estática executada separadamente | `QA-009` |
| JaCoCo | Relatório gerado manualmente após a falha | `QA-010` |
| CI | Histórico não consultado | `RISK-011` |
| Ferramentas | gitleaks/trivy/actionlint ausentes | `RISK-012` |
| Matriz visual | Completa fora do Git | Manifesto + arquivo `/tmp` com hash |

## Conclusão

Os comandos do quickstart são reproduzíveis; os únicos desvios são as falhas
preexistentes do backend e as limitações de CI/ferramentas, todas registradas.
O manifesto e as contagens conferem, não há PII/segredos e o diff é documental.
