# Evidência QA — CI workflows

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (definição dos workflows) — `observed`; histórico de CI `not_available`
**Referências**: FR-024; SC-015; US5 AC2

## `ci.yml`

| Campo | Valor |
| --- | --- |
| Gatilhos | push em `main`, pull_request, workflow_dispatch |
| Concorrência | `ci-${{ github.ref }}`, cancel-in-progress |
| Permissões | `contents: read` |
| Artefatos | `backend-test-reports` (surefire, failsafe, jacoco), retenção 7 dias |

| Job | Runner | Comandos principais |
| --- | --- | --- |
| `versions` | ubuntu-latest | `bash -n .githooks/* deploy/scripts/*.sh`; `./deploy/scripts/check-version.sh` |
| `backend` | ubuntu-latest | `./mvnw -B --no-transfer-progress verify` (working-directory `server`) |
| `frontend` | ubuntu-latest | `npm ci --no-audit --no-fund`; `npm run openapi:check`; `npm run lint`; `npm run format:check`; `npm run typecheck`; `npm run test`; `npm run build` |
| `compose` | ubuntu-latest | `cp .env.example .env`; `mkdir -p secrets`; `docker compose config --quiet`; Compose release; `caddy validate`; `docker compose build` |

Equivalência local: `versions` ↔ `check-version.sh`; `backend` ↔ `./mvnw verify`;
`frontend` ↔ `npm run verify` + `format:check`; `compose` ↔ validações de
Compose (o `docker compose build` completo não foi executado na F00).

## `security.yml`

| Campo | Valor |
| --- | --- |
| Gatilhos | push `main`, pull_request, schedule `0 6 * * 1`, workflow_dispatch |
| Permissões | `contents: read` |

| Job | Runner | Comandos/ferramentas |
| --- | --- | --- |
| `secret-scan` | ubuntu-latest | gitleaks action com `.gitleaks.toml`, histórico completo |
| `dependency-scan` | ubuntu-latest | Trivy fs (vuln, secret, misconfig), HIGH/CRITICAL, skip `crypto-keys-test.json` |
| `container-scan` | ubuntu-latest | build server/client e Trivy image em ambos |

Equivalência local: **nenhuma** — `gitleaks`, `trivy` e `actionlint` não estão
instalados (ver `environment.md`). Verificações CI-only.

## `release.yml`

| Campo | Valor |
| --- | --- |
| Gatilhos | push de tag `v*` |
| Permissões | `contents: write`, `packages: write` |
| Registry | `ghcr.io` |

| Job | Runner | Comandos principais |
| --- | --- | --- |
| `version` | ubuntu-latest | `check-version.sh "${GITHUB_REF_NAME}"`; Compose release |
| `backend` | ubuntu-latest | `./mvnw -B --no-transfer-progress verify` |
| `frontend` | ubuntu-latest | `npm run format:check`; `npm run verify` |
| `e2e` | ubuntu-latest | `npx playwright install --with-deps chromium`; `npm run test:e2e` |
| `container-scan` | ubuntu-latest | build e Trivy das imagens |
| `images` | ubuntu-latest | buildx e push de server/client no GHCR com labels OCI |
| `release` | ubuntu-latest | `build-release-kit.sh`; GitHub Release com ZIP/TAR + SHA-256 + `release.json` |

Equivalência local: parcial (`check-version`, backend, frontend, e2e); build/push
de imagens, scan e publicação de release são CI-only e exigem tag.

## Histórico de execuções

`evidence: not_available`. O histórico do GitHub Actions não foi consultado nesta
execução; a baseline usa a definição dos workflows. Nenhum job de CI é
apresentado como execução local.

## Diferenças local ↔ CI

| Item | CI | Local |
| --- | --- | --- |
| SO | ubuntu-latest | Linux 7.2.9-1-cachyos |
| Node | 24.22.0 | 24.21.0 |
| TZ backend | `UTC` | `America/Sao_Paulo` |
| `gitleaks`/`trivy` | presentes via action | ausentes |
| `caddy validate` | via container | não executado |
| `docker compose build` | sim | não executado |
| Release | tag `v*` | não executado |
