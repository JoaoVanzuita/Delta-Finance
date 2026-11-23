# Evidência QA — contrato, versão e Compose

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:32:00-03:00`
**Classe**: execução — `observed`
**Referências**: FR-001, FR-022, FR-023, FR-029; SC-007, SC-009; US5 AC1

## Guarda de `schema.d.ts`

Antes de executar:

```bash
git diff --exit-code -- client/src/lib/api/schema.d.ts   # limpo
```

Depois de `openapi:check`:

```bash
git diff --exit-code -- client/src/lib/api/schema.d.ts   # limpo
```

O arquivo estava limpo no snapshot e permaneceu limpo; nenhum `git restore` foi
necessário.

## `openapi:check`

```bash
cd client && npm run openapi:check
```

| Item | Valor |
| --- | --- |
| Exit code | `0` |
| Duração | 2 s |
| `redocly lint` | `validated in 58ms` — contrato válido |
| `openapi-typescript` | `schema.d.ts` regenerado |
| `git diff` | sem diff |

## `check-version.sh`

```bash
./deploy/scripts/check-version.sh
```

| Item | Valor |
| --- | --- |
| Exit code | `0` |
| Saída | `[version] alinhada: 0.2.0-beta.2` |
| Duração | < 1 s |

## Compose de desenvolvimento

```bash
docker compose config --quiet
```

| Item | Valor |
| --- | --- |
| Exit code | `0` |
| Saída | vazia (sucesso) |

## Compose de release

```bash
cp deploy/release/.env.example .env.release
docker compose --env-file .env.release -f compose.release.yaml config --quiet
rm -f .env.release
```

| Item | Valor |
| --- | --- |
| Exit code | `0` |
| Saída | vazia (sucesso) |
| `.env.release` | Removido após a validação; é ignorado pelo Git (`.gitignore:16`) |

## Observações

- Nenhum arquivo de contrato, Compose ou Dockerfile foi alterado.
- O aviso de nova versão do Redocly CLI é informativo.
- Logs: `/tmp/opencode/openapi-check.log`, `/tmp/opencode/check-version.log`,
  `/tmp/opencode/compose-dev.log`, `/tmp/opencode/compose-release.log`.
