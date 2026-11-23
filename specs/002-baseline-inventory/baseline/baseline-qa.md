# Baseline de QA — build, testes e CI

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Referências**: FR-022–FR-026; SC-007, SC-013; US5 AC1–US5 AC4
**JSON**: [`qa-baseline.json`](./qa-baseline.json)
**Evidências**: [`evidence/qa/`](./evidence/qa/)

## Resumo das execuções

| ID | Comando | Status | Duração | Contagens |
| --- | --- | --- | --- | --- |
| `QA-001` | `./mvnw verify` (`server/`) | `failed` | 255 s | 352 passed / 3 failed / 355 total |
| `QA-002` | `npm run verify` (`client/`) | `passed` | 31 s | 210 passed / 210 |
| `QA-003` | `npm run format:check` | `passed` | 3 s | — |
| `QA-004` | `npm run test:e2e` | `passed` | 71 s | 91 passed / 91 |
| `QA-005` | `npm run openapi:check` | `passed` | 2 s | — |
| `QA-006` | `./deploy/scripts/check-version.sh` | `passed` | < 1 s | — |
| `QA-007` | `docker compose config --quiet` | `passed` | < 1 s | — |
| `QA-008` | Compose release (`--env-file .env.release`) | `passed` | < 1 s | — |
| `QA-009` | `spotless:check checkstyle:check spotbugs:check` | `passed` | 14 s | SpotBugs 0 |
| `QA-010` | `./mvnw jacoco:report` | `passed` | 2 s | — |
| `QA-011` | `npm run verify` (2ª) | `passed` | 27 s | 210 passed / 210 |
| `QA-012` | `npm run test:e2e` (2ª) | `passed` | 67 s | 91 passed / 91 |
| `QA-013` | `npm run screenshots` (2ª) | `passed` | 238 s | 230 passed / 230 |

## Segunda execução (SC-007)

| Gate | Primeira | Segunda | Resultado |
| --- | --- | --- | --- |
| `npm run verify` | 210/210; 31 s | 210/210; 27 s | Mesmas contagens |
| `npm run test:e2e` | 91/91; 71 s | 91/91; 67 s | Mesmas contagens |
| `npm run screenshots` | 230/230; 238 s | 230/230; 238 s | 229/230 PNGs idênticos |

A segunda execução confirmou os resultados; a única diferença foi o frame do
spinner em `02-login-submitting.png` (`RISK-013`). A saída da primeira execução
foi restaurada para preservar o `sourceManifest` da baseline. Evidência:
[`evidence/qa/second-run.md`](./evidence/qa/second-run.md).

## Backend

- Surefire: 105 testes, 0 falhas.
- Failsafe: 250 testes, 3 falhas.
- ArchUnit: 8/8.
- `MigrationIT`: 6/6.
- Spotless/Checkstyle/SpotBugs: PASS (execução separada, pois `verify` parou no
  failsafe).
- JaCoCo: 81,4% linhas, 64,0% branches, 94,4% classes.

Detalhes: [`evidence/qa/backend.md`](./evidence/qa/backend.md).

## Falhas preexistentes (`knownFailures`)

| ID | Suíte | Teste | Evidência | Preexistente |
| --- | --- | --- | --- | --- |
| `KF-001` | `InvoiceIT` | `estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio` | esperado `80.00`, obtido `0.00` | sim |
| `KF-002` | `InvoiceIT` | `transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva` | esperado 1 item, obtido 0 | sim |
| `KF-003` | `InvoiceIT` | `remocaoNaOrigemSuspendeEspelhoAteReativacao` | esperado `SOURCE_REMOVED`, obtido `POSTED` | sim |

Reexecução isolada reproduz 3/3 falhas. Nenhuma correção foi aplicada. A causa
provável é dependência de datas fixas de outubro/2026; isso é registrado como
risco, não como conclusão definitiva.

## Frontend

- `tsc`, ESLint, Vitest (43 arquivos/210 testes), build e `openapi:check`: PASS.
- `format:check`: PASS.
- E2E: 15 specs, 91 execuções, 91 passed.
- `schema.d.ts` limpo antes e depois.

Detalhes: [`evidence/qa/frontend.md`](./evidence/qa/frontend.md),
[`evidence/qa/e2e.md`](./evidence/qa/e2e.md),
[`evidence/qa/format.md`](./evidence/qa/format.md).

## Contrato, versão e Compose

- `redocly lint`: contrato válido.
- `openapi-typescript`: sem diff em `schema.d.ts`.
- `check-version.sh`: `0.2.0-beta.2` alinhada.
- Compose dev e release: `config --quiet` OK.

Detalhes: [`evidence/qa/contracts-compose.md`](./evidence/qa/contracts-compose.md).

## CI

| Workflow | Gatilhos | Jobs | Local equivalente |
| --- | --- | --- | --- |
| `ci.yml` | push main, PR, dispatch | versions, backend, frontend, compose | parcial |
| `security.yml` | push main, PR, schedule, dispatch | secret-scan, dependency-scan, container-scan | nenhum (CI-only) |
| `release.yml` | tag `v*` | version, backend, frontend, e2e, container-scan, images, release | parcial |

Histórico de execuções: `not_available`. Detalhes:
[`evidence/qa/ci.md`](./evidence/qa/ci.md).

## Bloqueios e riscos

| ID | Descrição | Impacto | Próximo passo | Status |
| --- | --- | --- | --- | --- |
| `RISK-001` | Reembolso antes da compra não revinculado | Despesa original integral | F01/F04 avaliar revinculação | open |
| `RISK-010` | `./mvnw verify` falha em 3 testes de `InvoiceIT` | Build local não fica verde | Tratar como preexistente em F01/F05; não corrigir na F00 | open |
| `RISK-011` | Histórico de CI não consultado | CI-only não comprovado por execução | Consultar quando disponível | open |
| `RISK-012` | gitleaks/trivy/actionlint ausentes | Segurança/workflows CI-only | Usar CI ou ambiente separado | accepted |
| `RISK-013` | `02-login-submitting.png` varia por frame de animação | 229/230 capturas são byte-idênticas; uma pode variar | Aceitar como limitação ou estabilizar a animação em F03/F05 | accepted |

## Limitações

- O backend não está verde por falhas preexistentes; isso é evidência de
  baseline, não regressão da F00.
- O E2E usa API mockada; o backend é coberto por `./mvnw verify`.
- O relatório JaCoCo não é gerado automaticamente quando o `verify` falha.
- Nenhum teste, workflow ou arquivo de produto foi alterado.

## Reprodução

```bash
(cd server && ./mvnw -B --no-transfer-progress verify)
(cd client && npm run verify)
(cd client && npm run format:check)
(cd client && npm run test:e2e)
(cd client && npm run openapi:check)
./deploy/scripts/check-version.sh
docker compose config --quiet
cp deploy/release/.env.example .env.release
docker compose --env-file .env.release -f compose.release.yaml config --quiet
rm -f .env.release
```
